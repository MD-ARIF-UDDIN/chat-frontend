import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import ClientChat from './pages/ClientChat';
import AdminConsole from './pages/AdminConsole';

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<ClientChat />} />
        <Route path="/client" element={<Navigate to="/" replace />} />
        <Route path="/admin" element={<AdminConsole />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}

export default App;
