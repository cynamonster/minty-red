import React from 'react';
import ReactDOM from 'react-dom/client';
import { OrbitDropGame } from './games/orbitdrop/OrbitDropGame';
import { ArcadePassProvider } from './shared/context/ArcadePassContext';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ArcadePassProvider>
      <div className="w-full min-h-[100dvh] bg-[#07090e] font-sans antialiased text-slate-100 flex justify-center relative">
        <OrbitDropGame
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
