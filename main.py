import os
import json
import re
import subprocess
import webbrowser
import time
from typing import List, Optional, Dict
from pydantic import BaseModel
from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, FileResponse
from fastapi.websockets import WebSocket, WebSocketDisconnect
from langgraph.graph import StateGraph, END
from groq import Groq
import asyncio

# --- CONFIG ---
client = Groq(api_key="")
MODEL = "llama-3.3-70b-versatile"

# --- STATE ---
class GraphState(BaseModel):
    userprompt: str
    edit_prompt: Optional[str] = None
    plan: Optional[dict] = None
    design_tokens: Optional[str] = None
    html_code: Optional[str] = None
    js_code: Optional[str] = None
    css_code: Optional[str] = None
    generated_files: dict = {}
    output_dir: str = ""
    framework: str = "html"
    logs: List[str] = []

# --- WebSocket Manager ---
class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []
    
    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)
    
    def disconnect(self, websocket: WebSocket):
        self.active_connections.remove(websocket)
    
    async def send_log(self, message: str, log_type: str = "info"):
        for connection in self.active_connections:
            try:
                await connection.send_json({
                    "type": "log",
                    "msg": message,
                    "log_type": log_type
                })
            except:
                pass
    
    async def send_status(self, status: str):
        for connection in self.active_connections:
            try:
                await connection.send_json({
                    "type": "status",
                    "msg": status
                })
            except:
                pass
    
    async def send_done(self, files: dict, framework: str):
        for connection in self.active_connections:
            try:
                await connection.send_json({
                    "type": "done",
                    "files": files,
                    "framework": framework,
                    "preview_html": files.get("index.html", "")
                })
            except:
                pass

manager = ConnectionManager()

# --- LLM CALL ---
def call_llm(prompt: str, temperature: float = 0.8, max_tokens: int = 8000) -> str:
    response = client.chat.completions.create(
        model=MODEL,
        messages=[{"role": "user", "content": prompt}],
        temperature=temperature,
        max_tokens=max_tokens
    )
    return response.choices[0].message.content

def clean_code(text: str) -> str:
    text = re.sub(r'```[\w]*\n?', '', text)
    text = re.sub(r'```\s*$', '', text)
    return text.strip()

def extract_json(text: str) -> dict:
    match = re.search(r'\{.*\}', text, re.DOTALL)
    if match:
        return json.loads(match.group())
    raise ValueError(f"No JSON found:\n{text}")

def detect_framework(prompt: str) -> str:
    p = prompt.lower()
    if "react" in p: return "react"
    if "vue" in p: return "vue"
    if "angular" in p: return "angular"
    if "typescript" in p: return "typescript"
    return "html"

def get_app_name(prompt: str) -> str:
    words = re.sub(r'[^a-zA-Z0-9 ]', '', prompt).split()[:3]
    return "_".join(words).lower() or "my_app"

# --- DESIGN SYSTEM ---
DESIGN_SYSTEM = """
DESIGN SYSTEM — FOLLOW EXACTLY:

COLOR PALETTE:
  - Background:     #0f0f13 (very dark, near black)
  - Surface:        #1a1a2e (dark navy cards/panels)
  - Primary:        #7060ff (electric indigo)
  - Primary2:       #a855f7 (deep purple)
  - Secondary:      #00e5c0 (teal accent)
  - Accent:         #ff6b6b (coral red)
  - Success:        #4ade80 (green)
  - Warning:        #fbbf24 (amber)
  - Text Primary:   #f0f0f0 (near white)
  - Text Secondary: #a0a0c0 (muted purple-gray)
  - Text Muted:     #606080 (dim)

TYPOGRAPHY:
  - Font: 'Inter', system-ui, -apple-system, sans-serif
  - Headings: font-weight 700-800, letter-spacing -0.5px
  - Code: 'JetBrains Mono', 'Fira Code', monospace

ANIMATIONS:
  - fadeIn: opacity 0→1, translateY 20px→0, duration 0.4s ease
  - slideIn: translateX -20px→0, opacity 0→1
  - pulse: scale 1→1.05→1 for loading states
  - shimmer: gradient animation for skeletons
"""

# --- AGENTS ---
async def planner_agent(state: GraphState):
    await manager.send_log(f"📋 Planning your {state.userprompt[:50]}...", "info")
    
    framework = detect_framework(state.userprompt)
    name = get_app_name(state.userprompt)
    
    # Include edit prompt in planning if provided
    edit_instruction = f"\nEDIT REQUEST: {state.edit_prompt}" if state.edit_prompt else ""
    
    prompt = f"""Analyze this UI request and create a detailed plan: {state.userprompt}{edit_instruction}

Return ONLY this JSON, no extra text:
{{
    "name": "{name}",
    "framework": "{framework}",
    "project_type": "web_app",
    "complexity": "high",
    "key_sections": ["hero", "features", "interactive", "footer"],
    "color_scheme": "dark_gradient",
    "animations": ["scroll", "hover", "entrance", "parallax"],
    "interactivity": ["modal", "form", "dynamic_content"]
}}"""
    
    try:
        data = extract_json(call_llm(prompt, temperature=0.7, max_tokens=500))
        await manager.send_log(f"✅ Plan created: {data.get('name', name)}", "success")
        return {"plan": data, "framework": framework}
    except Exception as e:
        await manager.send_log(f"⚠️ Planner fallback: {e}", "warning")
        return {"plan": {"name": name, "framework": framework}, "framework": framework}

async def style_agent(state: GraphState):
    await manager.send_log(f"🎨 Generating premium CSS...", "info")
    
    # Include edit instructions in style generation
    edit_instruction = f"\nEDIT INSTRUCTIONS TO APPLY: {state.edit_prompt}" if state.edit_prompt else ""
    
    prompt = f"""Generate COMPLETE, PRODUCTION-READY CSS for: {state.userprompt}{edit_instruction}

{DESIGN_SYSTEM}

REQUIREMENTS:
- Modern, premium design with smooth animations
- Responsive (mobile, tablet, desktop) using CSS Grid and Flexbox
- Glassmorphism effects, gradient backgrounds
- Custom cursor styling, parallax effects
- Card hover effects with scale and shadow
- Complete styling for ALL UI elements
- Use CSS custom properties (:root)
- Include @keyframes for all animations

Generate COMPLETE CSS code with NO placeholders. OUTPUT ONLY CSS, no explanations."""

    raw_css = call_llm(prompt, temperature=0.85, max_tokens=4000)
    css = clean_code(raw_css)
    
    await manager.send_log(f"✅ CSS generated ({len(css)} chars)", "success")
    return {"design_tokens": css, "css_code": css}

async def coder_agent(state: GraphState):
    await manager.send_log(f"📝 Generating HTML structure...", "info")
    
    # Include edit instructions in HTML generation
    edit_instruction = f"\nEDIT INSTRUCTIONS TO APPLY: {state.edit_prompt}" if state.edit_prompt else ""
    
    prompt = f"""Generate COMPLETE HTML for: {state.userprompt}{edit_instruction}

{DESIGN_SYSTEM}

REQUIREMENTS:
- Modern HTML5 with proper meta tags and semantic structure
- Navigation menu, hero section, features grid
- Interactive elements, contact form, footer
- Link to style.css and script.js
- Include Font Awesome and Google Fonts
- Mobile-first responsive design

Generate COMPLETE HTML with all sections. OUTPUT ONLY HTML, no explanations."""

    raw_html = call_llm(prompt, temperature=0.9, max_tokens=4000)
    html = clean_code(raw_html)
    
    # Ensure proper structure
    if '<!DOCTYPE html>' not in html:
        html = f"""<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>AI Generated App</title>
    <link rel="stylesheet" href="style.css">
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">
</head>
<body>
{html}
<script src="script.js"></script>
</body>
</html>"""
    
    await manager.send_log(f"✅ HTML generated ({len(html)} chars)", "success")
    return {"html_code": html}

async def js_agent(state: GraphState):
    await manager.send_log(f"⚡ Generating JavaScript interactions...", "info")
    
    # Include edit instructions in JS generation
    edit_instruction = f"\nEDIT INSTRUCTIONS TO APPLY: {state.edit_prompt}" if state.edit_prompt else ""
    
    prompt = f"""Generate COMPLETE JavaScript for: {state.userprompt}{edit_instruction}

REQUIREMENTS:
- Modern ES6+ syntax
- Custom cursor follower, smooth scroll
- Scroll reveal animations (Intersection Observer)
- Form validation with real-time feedback
- Toast notifications
- Card hover effects and 3D tilt
- All interactive elements must work
- No external dependencies, vanilla JS only

Generate COMPLETE JavaScript code. OUTPUT ONLY JS, no explanations."""

    raw_js = call_llm(prompt, temperature=0.85, max_tokens=4000)
    js = clean_code(raw_js)
    
    await manager.send_log(f"✅ JavaScript generated ({len(js)} chars)", "success")
    return {"js_code": js}

async def assembly_agent(state: GraphState):
    await manager.send_log(f"📦 Assembling final files...", "info")
    
    files = {
        "index.html": state.html_code,
        "style.css": state.design_tokens or state.css_code,
        "script.js": state.js_code
    }
    
    # Save to disk
    output_dir = get_app_name(state.userprompt)
    os.makedirs(output_dir, exist_ok=True)
    
    for filename, content in files.items():
        filepath = os.path.join(output_dir, filename)
        with open(filepath, "w", encoding="utf-8") as f:
            f.write(content)
    
    await manager.send_log(f"✅ Saved {len(files)} files to {output_dir}/", "success")
    
    return {
        "generated_files": files,
        "output_dir": output_dir
    }

# --- EDIT AGENT (New) ---
async def edit_agent(state: GraphState):
    """Apply edit instructions to existing or new code"""
    if not state.edit_prompt:
        return {}
    
    await manager.send_log(f"✏️ Applying edit: {state.edit_prompt[:50]}...", "info")
    
    # If we have existing files, modify them
    if state.generated_files:
        files = state.generated_files
        for filename, content in files.items():
            ext = filename.split('.')[-1].lower()
            
            edit_prompt = f"""Apply this edit to the {filename} file.

EDIT INSTRUCTION: {state.edit_prompt}

CURRENT CODE:
{content}

{DESIGN_SYSTEM}

Apply the edit carefully while maintaining all existing functionality.
Return ONLY the complete updated code for {filename}. No explanations."""

            try:
                updated_code = clean_code(call_llm(edit_prompt, temperature=0.8, max_tokens=4000))
                files[filename] = updated_code
                await manager.send_log(f"✅ Edited {filename}", "success")
            except Exception as e:
                await manager.send_log(f"⚠️ Failed to edit {filename}: {e}", "warning")
        
        return {"generated_files": files}
    
    return {}

# --- WORKFLOW ---
workflow = StateGraph(GraphState)
workflow.add_node("planner", planner_agent)
workflow.add_node("style", style_agent)
workflow.add_node("coder", coder_agent)
workflow.add_node("js", js_agent)
workflow.add_node("assembly", assembly_agent)
workflow.add_node("editor", edit_agent)

workflow.set_entry_point("planner")
workflow.add_edge("planner", "style")
workflow.add_edge("style", "coder")
workflow.add_edge("coder", "js")
workflow.add_edge("js", "assembly")
workflow.add_edge("assembly", "editor")
workflow.add_edge("editor", END)

agent = workflow.compile()

# --- FASTAPI APP ---
app = FastAPI(title="FORGE AI App Builder", description="Generate premium UIs with AI")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
    allow_credentials=True,
)

# --- WebSocket Endpoint ---
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            data = await websocket.receive_text()
            await manager.send_log(f"Received: {data}", "info")
    except WebSocketDisconnect:
        manager.disconnect(websocket)

# --- Build Endpoint ---
@app.post("/build")
async def build_app(request: dict):
    user_prompt = request.get("userprompt", "")
    edit_prompt = request.get("edit_prompt", None)
    
    if not user_prompt:
        raise HTTPException(status_code=400, detail="Prompt is required")
    
    try:
        await manager.send_log(f"🚀 Starting build: {user_prompt[:50]}...", "info")
        if edit_prompt:
            await manager.send_log(f"✏️ With edits: {edit_prompt[:50]}...", "info")
        await manager.send_status("building")
        
        result = await agent.ainvoke({
            "userprompt": user_prompt,
            "edit_prompt": edit_prompt,
            "plan": {},
            "design_tokens": "",
            "html_code": "",
            "js_code": "",
            "css_code": "",
            "generated_files": {},
            "output_dir": "",
            "framework": detect_framework(user_prompt),
            "logs": []
        })
        
        await manager.send_log(f"✨ Build complete! {len(result['generated_files'])} files generated", "success")
        await manager.send_status("done")
        
        # Send files to frontend
        await manager.send_done(result['generated_files'], result.get('framework', 'html'))
        
        return JSONResponse({
            "status": "success",
            "message": "App built successfully",
            "files": result['generated_files'],
            "output_dir": result.get('output_dir', '')
        })
        
    except Exception as e:
        await manager.send_log(f"❌ Build failed: {str(e)}", "error")
        await manager.send_status("error")
        raise HTTPException(status_code=500, detail=str(e))

# --- Generate Endpoint (with edit support) ---
@app.post("/generate")
async def generate_site(request: dict):
    user_prompt = request.get("prompt", "")
    edit_prompt = request.get("edit_prompt", None)
    
    if not user_prompt:
        raise HTTPException(status_code=400, detail="Prompt is required")
    
    try:
        await manager.send_log(f"🎯 Generating: {user_prompt[:50]}...", "info")
        if edit_prompt:
            await manager.send_log(f"✏️ With edits: {edit_prompt[:50]}...", "info")
        
        result = await agent.ainvoke({
            "userprompt": user_prompt,
            "edit_prompt": edit_prompt,
            "plan": {},
            "design_tokens": "",
            "html_code": "",
            "js_code": "",
            "css_code": "",
            "generated_files": {},
            "output_dir": "",
            "framework": detect_framework(user_prompt),
            "logs": []
        })
        
        return JSONResponse({
            "status": "success",
            "message": "Premium UI generated successfully",
            "files": result["generated_files"]
        })
    
    except Exception as e:
        print(f"Error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Generation failed: {str(e)}")

@app.get("/health")
async def health_check():
    return {"status": "healthy", "model": MODEL, "websocket": "/ws"}

@app.get("/preview/{app_name}")
async def preview_app(app_name: str):
    """Serve generated app for preview"""
    index_path = os.path.join(app_name, "index.html")
    if os.path.exists(index_path):
        return FileResponse(index_path)
    raise HTTPException(status_code=404, detail="App not found")

# --- RUN ---
if __name__ == "__main__":
    import uvicorn
    print("=" * 55)
    print("🏗️  FORGE AI App Builder")
    print("=" * 55)
    print(f"🚀 Server running on http://0.0.0.0:8000")
    print(f"📡 WebSocket: ws://localhost:8000/ws")
    print(f"📝 POST /generate - Generate UI (supports edits)")
    print(f"🔨 POST /build - Build full app (supports edits)")
    print("=" * 55)
    uvicorn.run(app, host="0.0.0.0", port=8000, reload=True)