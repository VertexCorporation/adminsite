// Mobile networks can intermittently fail one of the Firebase CDN requests.
// Retry the affected SDK asset once, instead of failing the whole console.
const loadScriptOnce = (url, priority) =>
  new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const timer = setTimeout(() => {
      script.onload = script.onerror = null;
      script.remove();
      reject(new Error('SDK load timed out'));
    }, 10000);
    script.src = url;
    script.async = true;
    if (priority) script.fetchPriority = priority;
    script.onload = () => {
      clearTimeout(timer);
      script.onload = script.onerror = null;
      resolve();
    };
    script.onerror = () => {
      clearTimeout(timer);
      script.onload = script.onerror = null;
      script.remove();
      reject(new Error('SDK could not load'));
    };
    document.head.appendChild(script);
  });
const loadScript = async (url, priority) => {
  let lastError;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await loadScriptOnce(url, priority);
      return;
    } catch (error) {
      lastError = error;
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }
  throw lastError;
};

export { loadScript };
