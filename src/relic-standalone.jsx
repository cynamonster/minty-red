import React from 'react';
import ReactDOM from 'react-dom/client';
import { RelicGame } from './games/relic/RelicGame';
import { ArcadePassProvider } from './shared/context/ArcadePassContext';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ArcadePassProvider>
      <div className="w-full min-h-[100dvh] bg-[#0c0b0a] font-sans antialiased text-[#f5f0e6] flex justify-center relative">
        <RelicGame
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
