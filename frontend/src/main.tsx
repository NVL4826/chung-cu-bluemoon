import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import LocaleProvider from './i18n/LocaleContext';
// Reset mặc định của AntD (gồm xoá margin 8px của body) — thiếu import này
// toàn bộ layout bị lệch 8px sang phải/xuống, hở vệt trắng ở mép trái/trên.
import 'antd/dist/reset.css';
import './index.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Failed to find the root element');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <LocaleProvider>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </LocaleProvider>
  </React.StrictMode>,
);
