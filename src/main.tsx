import React from 'react';
import ReactDOM from 'react-dom/client';
import { inject } from '@vercel/analytics';
import App from './App';
import './index.css';

// 流量統計（Vercel Web Analytics）：不使用 cookie、不收集個人資料，只統計頁面瀏覽。
// 只在正式建置啟用（開發與測試不送資料）；分頁切換（pushState）會自動記錄。
// 需在 Vercel 後台的專案頁開啟 Web Analytics 才會開始收集。
if (import.meta.env.PROD) inject();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
