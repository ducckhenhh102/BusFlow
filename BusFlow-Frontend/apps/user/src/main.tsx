import React from 'react';
import ReactDOM from 'react-dom/client';
import { BUSFLOW_UI_VERSION } from '@busflow/ui';

function App() {
  return (
    <main>
      <h1>BusFlow Passenger Portal</h1>
      <p>UI v{BUSFLOW_UI_VERSION}</p>
    </main>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
