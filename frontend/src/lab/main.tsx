import {InternationalizationProvider} from '@astryxdesign/core/i18n';
import koKR from '@astryxdesign/core/locales/ko-KR.generated.js';
import {Theme} from '@astryxdesign/core/theme';
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';

import {policyTheme} from '../theme';
import {Root} from './Root';
import '../styles.css';
import './lab.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <InternationalizationProvider locale="ko-KR" messages={{'ko-KR': koKR}}>
      <Theme theme={policyTheme} mode="light">
        <Root />
      </Theme>
    </InternationalizationProvider>
  </StrictMode>,
);
