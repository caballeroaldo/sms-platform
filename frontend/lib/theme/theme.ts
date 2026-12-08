export type Theme = 'dark' | 'light';
export const THEME_STORAGE_KEY = 'sms-theme';

// Runs in the document head before the first paint. Only explicit saved values
// are accepted; dark remains the default used by the existing application.
export const themeInitScript = `(function(){var t='dark';try{var s=localStorage.getItem('${THEME_STORAGE_KEY}');if(s==='light'||s==='dark')t=s;}catch(e){}document.documentElement.dataset.theme=t;})();`;
