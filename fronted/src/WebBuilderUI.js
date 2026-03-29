import React, { useState } from 'react';

const WebBuilderUI = () => {
  const [prompt, setPrompt] = useState('');
  const [generatedFiles, setGeneratedFiles] = useState({}); // { 'index.html': '...', 'style.css': '...' }
  const [activeTab, setActiveTab] = useState('code'); // 'code' | 'preview'
  const [loading, setLoading] = useState(false);

  const handleGenerate = async () => {
    setLoading(true);
    const response = await fetch('http://localhost:8000/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt }),
    });
    const data = await response.json();
    setGeneratedFiles(data.files);
    setLoading(false);
  };

  // Combines HTML/CSS/JS for the iframe preview
  const generatePreviewContent = () => {
    if (!generatedFiles['index.html']) return "";
    let html = generatedFiles['index.html'];
    const css = `<style>${generatedFiles['style.css']}</style>`;
    const js = `<script>${generatedFiles['script.js']}</script>`;
    return html.replace('</head>', `${css}</head>`).replace('</body>', `${js}</body>`);
  };

  return (
    <div className="flex flex-col h-screen bg-gray-900 text-white p-4">
      {/* Top Bar */}
      <div className="flex gap-4 mb-4">
        <input 
          className="flex-1 p-2 rounded bg-gray-800 border border-gray-700"
          placeholder="e.g., Create a portfolio for a data scientist"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />
        <button 
          onClick={handleGenerate}
          className="bg-blue-600 px-6 py-2 rounded hover:bg-blue-500 transition"
          disabled={loading}
        >
          {loading ? 'Building...' : 'Generate Site'}
        </button>
      </div>

      {/* Main Workspace */}
      <div className="flex-1 flex gap-4 overflow-hidden">
        {/* Sidebar / File List */}
        <div className="w-48 bg-gray-800 p-2 rounded">
          <h3 className="text-xs font-bold uppercase text-gray-500 mb-2">Files</h3>
          {Object.keys(generatedFiles).map(name => (
            <div key={name} className="text-sm py-1 cursor-pointer text-blue-400">📄 {name}</div>
          ))}
        </div>

        {/* View Selection */}
        <div className="flex-1 flex flex-col bg-gray-800 rounded overflow-hidden">
          <div className="flex border-b border-gray-700">
            <button 
              onClick={() => setActiveTab('code')}
              className={`px-4 py-2 ${activeTab === 'code' ? 'bg-gray-700' : ''}`}
            >Code</button>
            <button 
              onClick={() => setActiveTab('preview')}
              className={`px-4 py-2 ${activeTab === 'preview' ? 'bg-gray-700' : ''}`}
            >Live Preview</button>
          </div>

          <div className="flex-1 p-4 overflow-auto">
            {activeTab === 'code' ? (
              <pre className="text-sm font-mono text-green-400">
                {generatedFiles['index.html'] || "Your code will appear here..."}
              </pre>
            ) : (
              <iframe 
                title="preview"
                srcDoc={generatePreviewContent()}
                className="w-full h-full bg-white rounded"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default WebBuilderUI;