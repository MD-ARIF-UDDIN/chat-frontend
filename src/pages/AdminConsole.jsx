import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import './AdminConsole.css';

// Configure BASE_URL
const BASE_URL = window.location.origin.includes('localhost')
  ? window.location.origin.replace('5173', '5002') // Redirect Vite dev port to Express dev port
  : 'https://chat-backend-dh33.onrender.com'; // Deployed Render backend URL

let socket;

export default function AdminConsole() {
  const [sessions, setSessions] = useState([]);
  const [activePhone, setActivePhone] = useState(null);
  const [activeName, setActiveName] = useState('');
  const [activePremiumCode, setActivePremiumCode] = useState('');
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [joinedRooms, setJoinedRooms] = useState({});
  const [showMobileFeed, setShowMobileFeed] = useState(false); // Mobile view control
  const [memberTyping, setMemberTyping] = useState(false); // Member typing state

  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  useEffect(() => {
    // Connect to Socket.io
    socket = io(BASE_URL);

    socket.on('receive_message', (msg) => {
      if (activePhone && msg.phone === activePhone) {
        setMessages((prev) => [...prev, msg]);
        // Auto mark as read if active
        fetch(`${BASE_URL}/api/chat/read/${activePhone}`, { method: 'POST' });
      }
    });

    socket.on('session_updated', loadSessions);

    // Listen to typing event
    socket.on('display_typing', ({ isTyping, role }) => {
      if (role === 'member') {
        setMemberTyping(isTyping);
      }
    });

    loadSessions();

    const interval = setInterval(loadSessions, 10000);

    return () => {
      clearInterval(interval);
      socket.disconnect();
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    };
  }, [activePhone]);


  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  const loadSessions = async () => {
    try {
      const res = await fetch(`${BASE_URL}/api/chat/sessions`);
      const data = await res.json();
      setSessions(data);
    } catch (err) {
      console.error('Error loading sessions:', err);
    }
  };

  const selectSession = async (phone, name, premiumCode) => {
    setActivePhone(phone);
    setActiveName(name);
    setActivePremiumCode(premiumCode);
    setShowMobileFeed(true); // Open feed on mobile

    // Mark as read
    await fetch(`${BASE_URL}/api/chat/read/${phone}`, { method: 'POST' });

    // Load History
    loadHistory(phone);
    loadSessions();
  };

  const loadHistory = async (phone) => {
    try {
      const res = await fetch(`${BASE_URL}/api/chat/history/${phone}`);
      const data = await res.json();
      setMessages(data);
    } catch (err) {
      console.error('Error loading history:', err);
    }
  };

  const joinRoomAsAgent = () => {
    if (!activePhone) return;

    socket.emit('join_room', {
      phone: activePhone,
      name: 'Support Agent',
      role: 'agent'
    });

    setJoinedRooms((prev) => ({ ...prev, [activePhone]: true }));
  };

  const handleInputChange = (e) => {
    setInput(e.target.value);
    if (!socket || !activePhone) return;

    socket.emit('typing', { phone: activePhone, isTyping: true, role: 'agent' });

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);

    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('typing', { phone: activePhone, isTyping: false, role: 'agent' });
    }, 1500);
  };

  const sendAgentMessage = () => {
    if (!input.trim() || !activePhone) return;

    // Join room first if not already joined
    if (!joinedRooms[activePhone]) {
      joinRoomAsAgent();
    }

    // Clear typing timeout and emit stopped typing
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    socket.emit('typing', { phone: activePhone, isTyping: false, role: 'agent' });

    socket.emit('send_message', {
      phone: activePhone,
      premiumCode: 'AGENT',
      sender: 'agent',
      senderName: 'Support Agent',
      text: input
    });
    setInput('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') sendAgentMessage();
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


  const isJoined = joinedRooms[activePhone] || false;

  return (
    <div className="admin-console-page">
      <header>
        <div className="logo">
          <i className="fa-solid fa-headset"></i>
          <span>Tuition Seba Forum <span>Agent Live Chat Console</span></span>
        </div>
      </header>

      <div className="console-container">
        {/* Sidebar */}
        <div className={`sidebar ${showMobileFeed ? 'mobile-hidden' : ''}`}>
          <div className="sidebar-header">Active Chat Sessions</div>
          <div className="sessions-list">
            {sessions.length === 0 ? (
              <div className="no-sessions">No active chat sessions</div>
            ) : (
              sessions.map((session) => (
                <div
                  key={session._id}
                  className={`session-item ${session._id === activePhone ? 'active' : ''}`}
                  onClick={() => selectSession(session._id, session.name, session.premiumCode)}
                >
                  <h4>{session.name}</h4>
                  <p>{session.lastMessage}</p>
                  {session.unreadCount > 0 && (
                    <span className="badge-unread">{session.unreadCount}</span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Chat Feed */}
        <div className={`chat-feed ${!activePhone ? 'empty' : ''} ${!showMobileFeed ? 'mobile-hidden' : ''}`}>
          {!activePhone ? (
            <div id="feedEmptyMessage">
              <i className="fa-solid fa-comment-slash"></i>
              <h3>No Chat Selected</h3>
            </div>
          ) : (
            <div className="feed-active">
              <div className="feed-header">
                <div className="member-info">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                    <button 
                      className="back-btn" 
                      onClick={() => setShowMobileFeed(false)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'white',
                        fontSize: '1.1rem',
                        cursor: 'pointer',
                        display: 'none' /* Will show in mobile CSS */
                      }}
                    >
                      <i className="fa-solid fa-arrow-left"></i>
                    </button>
                    <div>
                      <h3>{activeName}</h3>
                      <p>
                        <i className="fa-solid fa-phone"></i> {activePhone} |{' '}
                        <i className="fa-solid fa-star"></i> {activePremiumCode}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="feed-actions">
                  <span className="mode-badge">
                    {isJoined ? (
                      <>
                        <i className="fa-solid fa-user"></i> Agent Connected
                      </>
                    ) : (
                      <>
                        <i className="fa-solid fa-robot"></i> Bot Active
                      </>
                    )}
                  </span>
                  <button
                    className="join-btn"
                    disabled={isJoined}
                    onClick={joinRoomAsAgent}
                  >
                    {isJoined ? 'In Chat Room' : 'Join Chat Room'}
                  </button>
                </div>
              </div>
              <div className="messages-container">
                {messages.map((msg, i) => (
                  <div key={i} className={`message ${msg.sender}`}>
                    {renderMessageText(msg.text)}
                  </div>
                ))}
                {memberTyping && (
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
                  placeholder="Reply to member..."
                />
                <button className="send-btn" onClick={sendAgentMessage}>
                  <i className="fa-solid fa-paper-plane"></i>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

