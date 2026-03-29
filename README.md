# AITechLimited - AI Application Builder

Transform your ideas into fully functional web applications using natural language. No coding required.

## What is AITechLimited?

AITechLimited is an intelligent development platform that uses AI to convert plain English descriptions into production-ready HTML, CSS, and JavaScript applications. Simply describe what you want to build, and get a working website in seconds.

## Features

- **🤖 Natural Language to Code** - Type what you want, get working code
- **🎨 Professional Designs** - Modern dark theme with gradients and animations
- **📝 Edit & Refine** - Make specific changes using simple edit prompts
- **👁️ Live Preview** - See your app working in real-time
- **📁 Complete File Management** - Browse, copy, and download all generated files
- **📱 Responsive Testing** - Preview on mobile, tablet, and desktop
- **⚡ Split View** - Code and preview side-by-side
- **🔄 Real-time Build Logs** - Watch the AI build your app step by step

## What You Can Build

| Type | Examples |
|------|----------|
| **Utilities** | Calculator, Todo list, Weather app, Timer, Quiz |
| **Business** | Landing pages, Portfolio, Product showcase, Contact forms |
| **E-commerce** | Product cards, Store front, Shopping cart |
| **Dashboards** | Analytics, Crypto tracker, Task management |
| **Interactive** | Music player, Game, Chat interface |

## Quick Start

### Prerequisites

- Python 3.8 or higher
- Node.js 16 or higher
- Groq API key ([Get free key](https://console.groq.com))

### Installation

```bash
# Clone the repository
git clone https://github.com/yourusername/aitechlimited.git
cd aitechlimited

# Set up backend
python -m venv venv
venv\Scripts\activate  # Windows
source venv/bin/activate  # Mac/Linux

pip install fastapi uvicorn groq langgraph pydantic

# Set up frontend
npm install
