import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';

export default function SessionRoom() {
  const [searchParams] = useSearchParams();
  const { token } = useAuth();

  const [sessionId, setSessionId] = useState('');
  const [question, setQuestion] = useState('');
  const [voiceFile, setVoiceFile] = useState(null);

  const [currentMessage, setCurrentMessage] = useState('No session output yet.');
  const [currentAudio, setCurrentAudio] = useState('');
  const [status, setStatus] = useState('idle');
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [audioReady, setAudioReady] = useState(false);

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const audioRef = useRef(null);

  useEffect(() => {
    const fromQuery = searchParams.get('sessionId');
    if (fromQuery) {
      setSessionId(fromQuery);
    }
  }, [searchParams]);

  useEffect(() => {
    async function tryAutoPlay() {
      if (!currentAudio || !audioRef.current) {
        setAudioReady(false);
        setIsAudioPlaying(false);
        return;
      }

      setAudioReady(true);
      audioRef.current.currentTime = 0;

      try {
        await audioRef.current.play();
        setIsAudioPlaying(true);
      } catch (_) {
        setIsAudioPlaying(false);
      }
    }

    tryAutoPlay();
  }, [currentAudio]);

  async function continueTeaching() {
    if (!sessionId) {
      return;
    }

    setBusy(true);
    try {
      const result = await api.ai.continue(Number(sessionId), token);
      setCurrentMessage(result.message || 'No message returned.');
      setCurrentAudio(result.audio || '');
      setStatus(result.status || 'running');
    } catch (err) {
      setError(err.message || 'Continue failed');
    } finally {
      setBusy(false);
    }
  }

  async function playAudio() {
    if (!audioRef.current || !audioReady) {
      return;
    }

    try {
      await audioRef.current.play();
      setIsAudioPlaying(true);
    } catch (err) {
      setError('Unable to play audio automatically. Please try again.');
    }
  }

  function pauseAudio() {
    if (!audioRef.current || !audioReady) {
      return;
    }

    audioRef.current.pause();
    setIsAudioPlaying(false);
  }

  const statusClass = useMemo(() => {
    if (status.includes('waiting')) {
      return 'status-waiting';
    }
    if (status === 'running') {
      return 'status-running';
    }
    if (status === 'paused') {
      return 'status-paused';
    }
    return 'status-idle';
  }, [status]);

  async function runAction(action) {
    if (!sessionId) {
      setError('Enter a session ID first.');
      return;
    }

    setBusy(true);
    setError('');

    try {
      let result;
      if (action === 'start') {
        result = await api.ai.start(Number(sessionId), token);
      }
      if (action === 'continue') {
        result = await api.ai.continue(Number(sessionId), token);
      }
      if (action === 'ask') {
        if (!question.trim()) {
          throw new Error('Enter a question before asking.');
        }
        result = await api.ai.ask(Number(sessionId), question, token);
      }

      setCurrentMessage(result.message || result.answer || 'No message returned.');
      setCurrentAudio(result.audio || '');
      setStatus(result.status || (action === 'continue' ? 'running' : status));

      if (action === 'ask') {
        setQuestion('');
      }
    } catch (err) {
      setError(err.message || 'Action failed');
    } finally {
      setBusy(false);
    }
  }

  async function askByVoice(event) {
    event.preventDefault();
    if (!voiceFile) {
      setError('Select a voice file first.');
      return;
    }

    setBusy(true);
    setError('');

    try {
      const result = await api.voice.askVoice(voiceFile, token);
      setCurrentMessage(result.answer || 'Voice answer received.');
      setCurrentAudio(result.audio || '');
      setStatus('waiting_for_continue');
      setQuestion(result.transcribed_text || '');
    } catch (err) {
      setError(err.message || 'Voice ask failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell title="Session Room" subtitle="Run the live AI lesson loop: start, ask, continue, and voice interaction.">
      {error ? <div className="alert error">{error}</div> : null}

      <section className="session-grid">
        <article className="panel timeline-panel">
          <h2>Session Control</h2>
          <label>
            Session ID
            <input value={sessionId} onChange={(event) => setSessionId(event.target.value)} placeholder="e.g. 1" />
          </label>

          <div className="button-row">
            <button type="button" className="primary-btn" onClick={() => runAction('start')} disabled={busy}>Start</button>
            <button type="button" className="secondary-btn" onClick={() => runAction('continue')} disabled={busy}>Continue</button>
          </div>

          <label>
            Ask Question
            <textarea
              rows={4}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Ask a question based on classroom content"
            />
          </label>

          <button type="button" className="primary-btn" onClick={() => runAction('ask')} disabled={busy}>
            Ask AI
          </button>

          <form className="voice-upload" onSubmit={askByVoice}>
            <label>
              Voice File (.wav preferred)
              <input type="file" accept="audio/*" onChange={(event) => setVoiceFile(event.target.files?.[0] || null)} />
            </label>
            <button type="submit" className="secondary-btn" disabled={busy}>Ask by Voice</button>
          </form>
        </article>

        <article className="panel output-panel">
          <div className="panel-head">
            <h2>Live Output</h2>
            <span className={`status-pill ${statusClass}`}>{status}</span>
          </div>

          <div className="message-box">{currentMessage}</div>

          {currentAudio ? (
            <div className="audio-wrap">
              <p>Audio Playback</p>
              <div className="button-row">
                <button type="button" className="primary-btn" onClick={playAudio} disabled={!audioReady || isAudioPlaying || busy}>
                  Play
                </button>
                <button type="button" className="secondary-btn" onClick={pauseAudio} disabled={!audioReady || !isAudioPlaying || busy}>
                  Pause
                </button>
              </div>
              {status === 'waiting_for_continue' ? (
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={continueTeaching}
                  disabled={busy}
                >
                  Continue Teaching
                </button>
              ) : null}
              <audio
                ref={audioRef}
                src={currentAudio}
                preload="auto"
                onPlay={() => setIsAudioPlaying(true)}
                onPause={() => setIsAudioPlaying(false)}
                onEnded={() => setIsAudioPlaying(false)}
                style={{ display: 'none' }}
              />
            </div>
          ) : (
            <p className="muted">No audio available yet.</p>
          )}
        </article>
      </section>
    </AppShell>
  );
}
