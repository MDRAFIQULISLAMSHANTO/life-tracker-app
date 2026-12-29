export const KEY = 'livio_theme'

/** Runs in <head>, before anything is painted, so a dark page never flashes white. */
export const themeScript = `(function(){var d=document.documentElement,t;try{t=localStorage.getItem('${KEY}')}catch(e){}if(t!=='dark'&&t!=='light')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';d.classList.toggle('dark',t==='dark');d.setAttribute('data-theme',t)})()`
