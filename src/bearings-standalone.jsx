import React from 'react';
import ReactDOM from 'react-dom/client';
import { BearingsGame } from './games/bearings/BearingsGame';
import { ArcadePassProvider } from './shared/context/ArcadePassContext';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ArcadePassProvider>
      <div className="w-full min-h-[100dvh] bg-[#0b0c0e] font-sans antialiased text-slate-100 flex justify-center relative">
        <BearingsGame
          isStandalone={true}
          onHome={() => {
            window.open('https://minty.red/', '_blank');
          }}
          onSelectGame={(slug) => {
            window.open(`https://minty.red/${slug}`, '_blank');
          }}
        />
      </div>
    </ArcadePassProvider>
  </React.StrictMode>
);
