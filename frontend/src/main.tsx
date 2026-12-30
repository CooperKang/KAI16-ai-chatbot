import {InternationalizationProvider} from '@astryxdesign/core/i18n';
import koKR from '@astryxdesign/core/locales/ko-KR.generated.js';
import {Theme} from '@astryxdesign/core/theme';
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';

import {App} from './App';
import {switchboardTheme} from './theme';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <InternationalizationProvider locale="ko-KR" messages={{'ko-KR': koKR}}>
      <Theme theme={switchboardTheme} mode="light">
        <App />
      </Theme>
    </InternationalizationProvider>
  </StrictMode>,
);
