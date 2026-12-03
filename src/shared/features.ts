/**
 * On/off switches for features that are built but not ready to show.
 *
 * VOICE_ADVISOR_ENABLED: the live voice valuation advisor (floating button on
 * every page, plus the /api/live-voice WebSocket on the server). Hidden until
 * the Gemini Live setup is finished. Change to `true` to bring it back; the
 * component (src/components/LiveVoiceAdvisor.tsx) and server code are kept.
 */
export const VOICE_ADVISOR_ENABLED = false;
