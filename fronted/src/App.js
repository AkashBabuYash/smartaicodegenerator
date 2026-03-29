import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import './App.css';

// ===== CONSTANTS =====
const API = "http://localhost:8000";
const WS = "ws://localhost:8000/ws";

const EXAMPLES = [
  "create a modern sneaker store with product cards",
  "create a AI startup landing page with glassmorphism",
  "create a developer portfolio with 3D effects",
  "create a crypto dashboard with live charts",
  "create a food delivery app UI",
  "create a music player with playlist",
  "create a weather app with animations",
  "create a task management board",
  "create a calculator with dark theme",
  "create a todo app with local storage"
];

const EXT_META = {
  html: { icon: "🌐", color: "#ff9800", bg: "rgba(255,152,0,0.12)" },
  css:  { icon: "🎨", color: "#29b6f6", bg: "rgba(41,182,246,0.12)" },
  js:   { icon: "⚡", color: "#ffeb3b", bg: "rgba(255,235,59,0.12)" },
  jsx:  { icon: "⚛️", color: "#00bcd4", bg: "rgba(0,188,212,0.12)" },
  ts:   { icon: "🔷", color: "#1e88e5", bg: "rgba(30,136,229,0.12)" },
  tsx:  { icon: "🔷", color: "#1e88e5", bg: "rgba(30,136,229,0.12)" },
  json: { icon: "📋", color: "#ab47bc", bg: "rgba(156,39,176,0.12)" },
};

function App() {
  const [prompt, setPrompt] = useState('');
  const [editPrompt, setEditPrompt] = useState('');
  const [files, setFiles] = useState({});
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState('preview');
  const [selectedFile, setSelectedFile] = useState('index.html');
  const [previewWidth, setPreviewWidth] = useState('100%');
  const [logs, setLogs] = useState([]);
  const [status, setStatus] = useState('idle');
  const [progress, setProgress] = useState(0);
  const [toast, setToast] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [copied, setCopied] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [buildStep, setBuildStep] = useState('');

  const logRef = useRef(null);
  const progressInterval = useRef(null);
  const wsRef = useRef(null);

  // WebSocket Connection
  useEffect(() => {
    const connectWebSocket = () => {
      const ws = new WebSocket(WS);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('WebSocket connected');
        setWsConnected(true);
        addLog('✅ Connected to build server', 'success');
      };

      ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        
        if (data.type === 'log') {
          addLog(data.msg, data.log_type || 'info');
          if (data.msg.includes('Generating')) {
            setBuildStep(data.msg);
          }
        } else if (data.type === 'status') {
          setStatus(data.msg);
        } else if (data.type === 'done') {
          setFiles(data.files);
          setSelectedFile('index.html');
          setLoading(false);
          setStatus('done');
          stopProgress();
          addLog(`✨ Build complete! ${Object.keys(data.files).length} files generated`, 'success');
          showToast('App built successfully!', 'success');
          setView('preview');
        }
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        addLog('⚠️ WebSocket connection error', 'warning');
      };

      ws.onclose = () => {
        console.log('WebSocket disconnected');
        setWsConnected(false);
        setTimeout(connectWebSocket, 3000);
      };
    };

    connectWebSocket();
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  // Auto-scroll logs
  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [logs]);

  // Simulate progress during generation
  const startProgress = () => {
    setProgress(0);
    if (progressInterval.current) clearInterval(progressInterval.current);
    progressInterval.current = setInterval(() => {
      setProgress(prev => prev < 90 ? prev + Math.random() * 10 : prev);
    }, 500);
  };

  const stopProgress = () => {
    if (progressInterval.current) {
      clearInterval(progressInterval.current);
      setProgress(100);
      setTimeout(() => setProgress(0), 500);
    }
  };

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const addLog = (message, type = 'info') => {
    setLogs(prev => [...prev, { message, type, timestamp: new Date() }]);
  };

  const generate = async () => {
    if (!prompt.trim()) {
      showToast('Please enter a prompt', 'error');
      return;
    }
    
    setLoading(true);
    setStatus('building');
    setFiles({});
    setLogs([]);
    startProgress();
    addLog(`🎯 Starting build: "${prompt}"`, 'info');
    if (editPrompt) {
      addLog(`✏️ With edits: "${editPrompt}"`, 'info');
    }
    
    try {
      const response = await fetch(`${API}/build`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          userprompt: prompt,
          edit_prompt: editPrompt || null 
        })
      });
      
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      
      const data = await response.json();
      
      if (data.status === 'success') {
        addLog(`✅ Build request sent successfully`, 'success');
      } else {
        throw new Error(data.detail || 'Build failed');
      }
      
    } catch (error) {
      console.error('Error:', error);
      addLog(`❌ Error: ${error.message}`, 'error');
      showToast(`Failed to build: ${error.message}`, 'error');
      setStatus('error');
      setLoading(false);
      stopProgress();
    }
  };

  const getCombinedContent = () => {
    if (!files['index.html']) return "<html><body><h1>Loading...</h1></body></html>";
    
    let content = files['index.html'];
    const css = files['style.css'] ? `<style>${files['style.css']}</style>` : '';
    const js = files['script.js'] ? `<script>${files['script.js']}</script>` : '';
    
    // Inject CSS and JS into HTML
    if (css) {
      if (content.includes('</head>')) {
        content = content.replace('</head>', `${css}</head>`);
      } else {
        content = content.replace('<head>', `<head>${css}`);
      }
    }
    if (js) {
      if (content.includes('</body>')) {
        content = content.replace('</body>', `${js}</body>`);
      } else {
        content = content + js;
      }
    }
    
    return content;
  };

  const copyFile = () => {
    const code = files[selectedFile];
    if (!code) {
      showToast('No file selected', 'error');
      return;
    }
    
    navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      showToast('Code copied to clipboard!', 'success');
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {
      showToast('Failed to copy code', 'error');
    });
  };

  const downloadFile = () => {
    const code = files[selectedFile];
    if (!code) {
      showToast('No file selected', 'error');
      return;
    }
    
    const blob = new Blob([code], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = selectedFile;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Downloaded ${selectedFile}`, 'success');
  };

  const downloadAllFiles = () => {
    if (Object.keys(files).length === 0) {
      showToast('No files to download', 'error');
      return;
    }
    
    // Create a zip of all files (simplified - just show individual downloads)
    Object.keys(files).forEach(filename => {
      const blob = new Blob([files[filename]], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      setTimeout(() => {}, 100);
    });
    showToast(`Downloaded ${Object.keys(files).length} files`, 'success');
  };

  const openInNewTab = () => {
    const html = getCombinedContent();
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
    URL.revokeObjectURL(url);
  };

  const clearAll = () => {
    setFiles({});
    setLogs([]);
    setPrompt('');
    setEditPrompt('');
    setSelectedFile('index.html');
    showToast('Cleared all files', 'info');
  };

  const getFileIcon = (filename) => {
    const ext = filename.split('.').pop().toLowerCase();
    return EXT_META[ext] || { icon: "📄", color: "#8888b8", bg: "rgba(130,120,220,0.1)" };
  };

  const getStatusColor = () => {
    switch(status) {
      case 'building': return '#ffd166';
      case 'done': return '#06d6a0';
      case 'error': return '#ef476f';
      default: return '#44446a';
    }
  };

  const getStatusText = () => {
    switch(status) {
      case 'building': return 'BUILDING...';
      case 'done': return 'READY';
      case 'error': return 'ERROR';
      default: return 'IDLE';
    }
  };

  return (
    <div className="forge-root">
      {/* Toast Notification */}
      {toast && (
        <div className={`forge-toast ${toast.type}`}>
          <span className="toast-icon">
            {toast.type === 'success' ? '✓' : toast.type === 'error' ? '✕' : 'ℹ'}
          </span>
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <header className="forge-header">
        <div className="header-left">
          <button 
            className="sidebar-toggle"
            onClick={() => setSidebarOpen(!sidebarOpen)}
          >
            {sidebarOpen ? '◀' : '▶'}
          </button>
          <div className="logo">
            <div className="logo-icon">✦</div>
            <div className="logo-text">
              <span className="logo-main">AITechLimited</span>
              <span className="logo-sub">AI APP BUILDER</span>
            </div>
          </div>
          <div className="status-pill">
            <span className="status-dot" style={{ background: getStatusColor() }}></span>
            <span className="status-text">{getStatusText()}</span>
          </div>
          <div className={`ws-indicator ${wsConnected ? 'connected' : 'disconnected'}`}>
            <span className="ws-dot"></span>
            <span className="ws-text">{wsConnected ? 'LIVE' : 'OFFLINE'}</span>
          </div>
        </div>

        <div className="header-center">
          <div className="prompt-container">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe the website you want to build..."
              rows={2}
              onKeyDown={(e) => e.key === 'Enter' && e.ctrlKey && generate()}
            />
            <input
              type="text"
              value={editPrompt}
              onChange={(e) => setEditPrompt(e.target.value)}
              placeholder="✏️ Optional: Specific edits or improvements..."
              className="edit-input"
            />
          </div>
        </div>

        <div className="header-right">
          <button 
            className="generate-btn" 
            onClick={generate} 
            disabled={loading || !prompt.trim()}
          >
            {loading ? (
              <>
                <div className="spinner"></div>
                <span>BUILDING {Math.floor(progress)}%</span>
              </>
            ) : (
              <>
                <span className="btn-icon">⚡</span>
                <span>BUILD APP</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Progress Bar */}
      {loading && (
        <div className="progress-container">
          <div className="progress-bar" style={{ width: `${progress}%` }}>
            <div className="progress-glow"></div>
          </div>
          {buildStep && (
            <div className="build-step">{buildStep}</div>
          )}
        </div>
      )}

      <main className="forge-main">
        {/* Sidebar - Files */}
        {sidebarOpen && (
          <aside className="forge-sidebar">
            <div className="sidebar-header">
              <span className="sidebar-title">PROJECT FILES</span>
              <span className="file-count">{Object.keys(files).length}</span>
              {Object.keys(files).length > 0 && (
                <button className="clear-btn" onClick={clearAll} title="Clear all">
                  🗑️
                </button>
              )}
            </div>
            
            <div className="file-tree">
              {Object.keys(files).length === 0 ? (
                <div className="empty-files">
                  <span className="empty-icon">📁</span>
                  <span>No files yet</span>
                  <span className="empty-hint">Generate something!</span>
                </div>
              ) : (
                Object.keys(files).map(filename => {
                  const meta = getFileIcon(filename);
                  return (
                    <div
                      key={filename}
                      className={`file-item ${selectedFile === filename ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedFile(filename);
                        if (view === 'preview') setView('code');
                      }}
                    >
                      <span className="file-icon" style={{ color: meta.color }}>
                        {meta.icon}
                      </span>
                      <span className="file-name">{filename}</span>
                      <span className="file-ext" style={{ background: meta.bg, color: meta.color }}>
                        {filename.split('.').pop()}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            {/* Console Logs */}
            <div className="console-panel">
              <div className="console-header">
                <span className="console-title">CONSOLE</span>
                <button 
                  className="console-clear"
                  onClick={() => setLogs([])}
                >
                  Clear
                </button>
              </div>
              <div className="console-logs" ref={logRef}>
                {logs.length === 0 ? (
                  <div className="console-empty">
                    <span>💡 Build something to see logs</span>
                  </div>
                ) : (
                  logs.map((log, i) => (
                    <div key={i} className={`console-log ${log.type}`}>
                      <span className="log-time">
                        {log.timestamp.toLocaleTimeString()}
                      </span>
                      <span className="log-message">{log.message}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </aside>
        )}

        {/* Main Content Area */}
        <section className="forge-content">
          {/* View Controls */}
          <div className="content-header">
            <div className="view-tabs">
              <button
                className={`view-tab ${view === 'preview' ? 'active' : ''}`}
                onClick={() => setView('preview')}
              >
                <span className="tab-icon">👁</span>
                <span>PREVIEW</span>
              </button>
              <button
                className={`view-tab ${view === 'code' ? 'active' : ''}`}
                onClick={() => setView('code')}
              >
                <span className="tab-icon">⌨</span>
                <span>CODE</span>
              </button>
              <button
                className={`view-tab ${view === 'split' ? 'active' : ''}`}
                onClick={() => setView('split')}
              >
                <span className="tab-icon">⊟</span>
                <span>SPLIT</span>
              </button>
            </div>

            <div className="action-buttons">
              {view === 'preview' && (
                <div className="device-buttons">
                  <button onClick={() => setPreviewWidth('375px')} title="Mobile">📱</button>
                  <button onClick={() => setPreviewWidth('768px')} title="Tablet">📟</button>
                  <button onClick={() => setPreviewWidth('100%')} title="Desktop">🖥</button>
                </div>
              )}
              {view === 'code' && files[selectedFile] && (
                <>
                  <button className="action-btn" onClick={copyFile}>
                    {copied ? '✓ Copied!' : '📋 Copy'}
                  </button>
                  <button className="action-btn" onClick={downloadFile}>
                    💾 Download
                  </button>
                </>
              )}
              {Object.keys(files).length > 0 && (
                <>
                  <button className="action-btn" onClick={downloadAllFiles}>
                    📦 Download All
                  </button>
                  <button className="action-btn" onClick={openInNewTab}>
                    ↗ Open New Tab
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Content Display */}
          <div className="content-display">
            {view === 'code' && (
              <div className="code-view">
                <div className="code-header">
                  <span className="code-filename">{selectedFile}</span>
                  <span className="code-stats">
                    {files[selectedFile]?.split('\n').length || 0} lines
                  </span>
                </div>
                <pre className="code-editor">
                  <code>{files[selectedFile] || '// Select a file from the sidebar'}</code>
                </pre>
              </div>
            )}

            {view === 'preview' && (
              <div className="preview-view">
                {loading ? (
                  <div className="preview-loading">
                    <div className="loading-spinner"></div>
                    <div className="loading-text">Building your app...</div>
                    <div className="loading-sub">This may take a few seconds</div>
                    {buildStep && <div className="loading-step">{buildStep}</div>}
                  </div>
                ) : files['index.html'] ? (
                  <div className="preview-frame" style={{ width: previewWidth }}>
                    <iframe
                      title="preview"
                      srcDoc={getCombinedContent()}
                      sandbox="allow-scripts allow-same-origin allow-forms"
                    />
                  </div>
                ) : (
                  <div className="preview-empty">
                    <div className="empty-state">
                      <span className="empty-emoji">🎨</span>
                      <h3>Create something amazing</h3>
                      <p>Describe your ideal website in the prompt above and hit BUILD</p>
                      <div className="example-prompts">
                        {EXAMPLES.slice(0, 6).map(ex => (
                          <button
                            key={ex}
                            className="example-chip"
                            onClick={() => setPrompt(ex)}
                          >
                            {ex.replace('create a ', '').replace(' with', '\n').split('\n')[0].substring(0, 30)}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {view === 'split' && (
              <div className="split-view">
                <div className="split-preview">
                  <div className="split-header">PREVIEW</div>
                  <div className="preview-frame" style={{ width: '100%' }}>
                    <iframe
                      title="split-preview"
                      srcDoc={getCombinedContent()}
                      sandbox="allow-scripts allow-same-origin allow-forms"
                    />
                  </div>
                </div>
                <div className="split-code">
                  <div className="split-header">
                    <span>CODE</span>
                    <span className="code-filename-sm">{selectedFile}</span>
                  </div>
                  <pre className="code-editor-small">
                    <code>{files[selectedFile] || '// Select a file'}</code>
                  </pre>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

export default App;