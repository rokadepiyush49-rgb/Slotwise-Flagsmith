import { createRoot } from 'react-dom/client';
import { FlagsmithProvider } from '@flagsmith/flagsmith/react';
import App from './App.jsx';
import { flagsmith, flagsmithOptions } from './flagsmith.js';
import './styles.css';

createRoot(document.getElementById('root')).render(
  <FlagsmithProvider flagsmith={flagsmith} options={flagsmithOptions}>
    <App />
  </FlagsmithProvider>,
);
