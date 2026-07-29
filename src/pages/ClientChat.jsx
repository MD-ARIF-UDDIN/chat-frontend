import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import './ClientChat.css';

// Configure BASE_URL
const BASE_URL = window.location.origin.includes('localhost')
  ? window.location.origin.replace('5173', '5002') // Redirect Vite dev port to Express dev port
  : 'https://chat-backend-dh33.onrender.com'; // Deployed Render backend URL

let socket;

export default function ClientChat() {
  const [phone, setPhone] = useState('01711223344'); // Pre-fill Anisur Rahman for ease of testing
  const [premiumCode, setPremiumCode] = useState('PREM-9021'); // Pre-fill Anisur Rahman
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [agentOnline, setAgentOnline] = useState(false);
  const [agentTyping, setAgentTyping] = useState(false); // Typing state

  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  useEffect(() => {
    // Scroll to bottom on new messages
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  useEffect(() => {
    if (!user) return;

    // Connect to Socket.io
    socket = io(BASE_URL);

    socket.emit('join_room', { phone: user.phone, name: user.name, role: 'member' });

    // Listen to messages
    socket.on('receive_message', (msg) => {
      if (msg.phone === user.phone) {
        setMessages((prev) => [...prev, msg]);
      }
    });

    // Listen to agent online/offline status
    socket.on('agent_status', ({ agentOnline }) => {
      setAgentOnline(agentOnline);
    });

    // Listen to typing event
    socket.on('display_typing', ({ isTyping, role }) => {
      if (role === 'agent') {
        setAgentTyping(isTyping);
      }
    });

    return () => {
      socket.emit('leave_room', { phone: user.phone, role: 'member' });
      socket.disconnect();
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    };
  }, [user]);


  const handleVerify = async (e) => {
    e.preventDefault();
    if (!phone.trim() || !premiumCode.trim()) return;

    setError('');
    setLoading(true);

    try {
      const res = await fetch(`${BASE_URL}/api/chat/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, premiumCode })
      });
      const data = await res.json();

      if (data.success) {
        setUser(data);
        // Load history
        const histRes = await fetch(`${BASE_URL}/api/chat/history/${data.phone}`);
        const histData = await histRes.json();
        
        if (histData.length === 0) {
          setMessages([
            {
              sender: 'bot',
              text: `Welcome, **${data.name}**! 🤖\nHow can we assist you? Please choose one of the options below:\n\n1. **Payment**\n2. **Status**\n3. **Agent**`
            }
          ]);
        } else {
          setMessages(histData);
        }
      } else {
        setError(data.message || 'Verification failed.');
      }
    } catch (err) {
      console.error(err);
      setError('Connection to chat server failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (e) => {
    setInput(e.target.value);
    if (!socket || !user) return;

    socket.emit('typing', { phone: user.phone, isTyping: true, role: 'member' });

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);

    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('typing', { phone: user.phone, isTyping: false, role: 'member' });
    }, 1500);
  };

  const handleSend = () => {
    if (!input.trim() || !user) return;

    // Clear typing indicator on send
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    socket.emit('typing', { phone: user.phone, isTyping: false, role: 'member' });

    socket.emit('send_message', {
      phone: user.phone,
      premiumCode: user.premiumCode,
      sender: 'member',
      senderName: user.name,
      text: input
    });
    setInput('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') handleSend();
  };

  const fillVerify = (testPhone, testCode) => {
    setPhone(testPhone);
    setPremiumCode(testCode);
  };

  const renderMessageText = (text) => {
    return text.split('\n').map((line, idx) => {
      const parts = line.split('**');
      return (
        <span key={idx}>
          {idx > 0 && <br />}
          {parts.map((part, pIdx) => {
            if (pIdx % 2 === 1) {
              return <strong key={pIdx}>{part}</strong>;
            }
            const subParts = part.split('*');
            return subParts.map((subPart, sIdx) => {
              if (sIdx % 2 === 1) {
                return <em key={sIdx}>{subPart}</em>;
              }
              return subPart;
            });
          })}
        </span>
      );
    });
  };


  return (
    <div className="client-chat-page">
      <div className="chat-container">
        {!user ? (
          <div className="screen verify-screen">
            <div className="verify-icon">
              <i className="fa-solid fa-comments"></i>
            </div>
            <h2>Premium Member Support</h2>
            <p className="subtitle">Enter your details to verify and connect with agents</p>
            
            <form onSubmit={handleVerify} style={{ width: '100%' }}>
              <div className="form-group">
                <label>Phone Number</label>
                <div className="input-wrapper">
                  <i className="fa-solid fa-phone"></i>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. 01711223344"
                    required
                  />
                </div>
              </div>
              <div className="form-group">
                <label>Premium Code</label>
                <div className="input-wrapper">
                  <i className="fa-solid fa-key"></i>
                  <input
                    type="text"
                    value={premiumCode}
                    onChange={(e) => setPremiumCode(e.target.value)}
                    placeholder="e.g. PREM-9021"
                    required
                  />
                </div>
              </div>
              <button type="submit" className="verify-btn" disabled={loading}>
                {loading ? (
                  <span>Verifying <i className="fa-solid fa-spinner fa-spin"></i></span>
                ) : (
                  <span>Verify & Join Live Chat <i className="fa-solid fa-arrow-right"></i></span>
                )}
              </button>
              {error && <div className="error-msg">{error}</div>}
            </form>
          </div>
        ) : (
          <div className="screen chat-screen">
            <div className="chat-header">
              <i className="fa-solid fa-headset robot-icon"></i>
              <div>
                <h3>{user.name}</h3>
                <p>
                  {agentOnline ? (
                    <>
                      <span style={{
                        display: 'inline-block',
                        width: '7px',
                        height: '7px',
                        background: '#48bb78',
                        borderRadius: '50%',
                        marginRight: '5px'
                      }}></span>
                      Agent Online
                    </>
                  ) : (
                    'Bot Active'
                  )}
                </p>
              </div>
            </div>
            <div className="messages-container">
              {messages.map((msg, i) => (
                <div key={i} className={`message ${msg.sender}`}>
                  {renderMessageText(msg.text)}
                </div>
              ))}
              {agentTyping && (
                <div className="typing-indicator">
                  <span></span><span></span><span></span>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
            <div className="input-area">
              <input
                type="text"
                value={input}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                placeholder="Write a message..."
              />
              <button className="send-btn" onClick={handleSend}>
                <i className="fa-solid fa-paper-plane"></i>
              </button>
            </div>
          </div>
        )}
      </div>


      {!user && (
        <div className="demo-helpers">
          <span>Test Accounts:</span>
          <button onClick={() => fillVerify('01711223344', 'PREM-9021')}>Anisur (01711223344)</button>
          <button onClick={() => fillVerify('01888777666', 'PREM-5512')}>Taskin (01888777666)</button>
        </div>
      )}
    </div>
  );
}
