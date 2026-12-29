/** The AI chat has no button of its own on the page: the top bar, the + menu and the search open it. */
export const OPEN_AI = 'livio:open-ai'
export const openAi = () => window.dispatchEvent(new Event(OPEN_AI))
