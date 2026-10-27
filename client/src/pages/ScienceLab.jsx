import { useState, useRef, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import AtomScene from '../modules/science-lab/AtomScene';
import PrismScene from '../modules/science-lab/PrismScene';
import MagnetScene from '../modules/science-lab/MagnetScene';
import BodyScene from '../modules/science-lab/BodyScene';
import PlantScene from '../modules/science-lab/PlantScene';
import NaturalDisastersScene from '../modules/science-lab/NaturalDisastersScene';
import AirScene from '../modules/science-lab/AirScene';
import EvolutionScene from '../modules/science-lab/EvolutionScene';
import LifeOnEarthScene from '../modules/science-lab/LifeOnEarthScene';
import SimpleMachinesScene from '../modules/science-lab/SimpleMachinesScene';
import TheUniverseScene from '../modules/science-lab/TheUniverseScene';
import LawsOfMotionScene from '../modules/science-lab/LawsOfMotionScene';
import PlantStructureScene from '../modules/science-lab/PlantStructureScene';
import SortingScene from '../modules/dsa-lab/SortingScene';
import BinaryTreeScene from '../modules/dsa-lab/BinaryTreeScene';
import ArraysScene from '../modules/dsa-lab/ArraysScene'
import StackScene from '../modules/dsa-lab/StackScene'
import PeriodicClassificationScene from '../modules/science-lab/PeriodicClassificationScene';
import PhysicsOpticsScene from '../modules/science-lab/PhysicsOpticsScene';
import RotationalDynamicsScene from '../modules/science-lab/RotationalDynamicsScene';
import ChemicalBondingScene from '../modules/science-lab/ChemicalBondingScene';
import { getTopic, dsTopicIds, algoTopicIds } from '../data/topics';
import { saveLesson } from '../api/progressApi';
import { useSettings } from '../lib/settingsStore';

const canFullscreen = typeof document !== 'undefined' && !!document.documentElement.requestFullscreen;

const sceneComponents = {
  atom: AtomScene,
  'rainbow-colors': PrismScene,
  'magnet-magic': MagnetScene,
  'my-body': BodyScene,
  'plants-around-us': PlantScene,
  'natural-disasters': NaturalDisastersScene,
  'life-on-earth': LifeOnEarthScene,
  'air': AirScene,
  'evolution-of-mankind': EvolutionScene,
  'simple-machines': SimpleMachinesScene,
  'the-universe': TheUniverseScene,
  'laws-of-motion': LawsOfMotionScene,
  'plant-structure-function': PlantStructureScene,
  'dsa-sorting': SortingScene,
  'dsa-binary-trees': BinaryTreeScene,
  'dsa-arrays': ArraysScene,
  'dsa-stack': StackScene,
  'periodic-classification': PeriodicClassificationScene,
  'phy11-optics': PhysicsOpticsScene,
  'phy12-rotational-dynamics': RotationalDynamicsScene,
  'chem11-chemical-bonding': ChemicalBondingScene,
};
const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;

// section: undefined = Science Lab, 'ds' = Data Structures page, 'algo' = Algorithms page
const SECTIONS = {
  ds: { ids: dsTopicIds, base: '/ds-visualizer', title: 'Data Structures', color: '#7c5cff', blurb: 'Pick a data structure and watch it come alive in 3D.' },
  algo: { ids: algoTopicIds, base: '/algo-visualizer', title: 'Algorithms', color: '#00b894', blurb: 'Pick an algorithm and watch how it thinks, step by step.' },
};

function ScienceLab({ section }) {
  const [searchParams] = useSearchParams();
  const sec = SECTIONS[section] || null;
  const base = sec ? sec.base : '/science-lab';
  const topicParam = searchParams.get('topic');
  const showGallery = !!sec && !topicParam;
  const topicId = topicParam || (sec ? sec.ids[0] : 'atom');
  const topic = getTopic(topicId) || getTopic(sec ? sec.ids[0] : 'atom');
  const steps = topic.steps || [];
  const SceneComponent = sceneComponents[topic.id];
  const hasLesson = steps.length > 0 && !!SceneComponent;
  const last = hasLesson ? steps.length - 1 : 0;

  const [stepIndex, setStepIndex] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [lessonOn, setLessonOn] = useState(false);
  const [wordIdx, setWordIdx] = useState(-1);
  const [cfg] = useSettings();
  const canSpeak = supported && cfg.voiceOn;
  const [isFs, setIsFs] = useState(false);
  const [capOpen, setCapOpen] = useState(true);
  const [readyId, setReadyId] = useState('');
  const labRef = useRef(null);
  const narrow = typeof window !== 'undefined' && window.innerWidth <= 700;

  const lessonRef = useRef(false);
  const token = useRef(0);
  const timers = useRef({ tick: null, next: null });

  // Reset to step 0 whenever the topic changes
  useEffect(() => {
    const s = cfg.resume ? parseInt(searchParams.get('step'), 10) : NaN;
    setStepIndex(Number.isFinite(s) && s > 0 ? Math.min(s, Math.max(0, steps.length - 1)) : 0);
    setReadyId(topicId);
    setLessonOn(false);
    setSpeaking(false);
    setWordIdx(-1);
    lessonRef.current = false;
    token.current += 1;
    clearInterval(timers.current.tick);
    clearTimeout(timers.current.next);
    if (supported) window.speechSynthesis.cancel();
  }, [topicId]);
  // Save where the learner is, so the Dashboard can show "Continue learning"
  useEffect(() => {
    if (!hasLesson || showGallery || readyId !== topicId) return;
    saveLesson({
      topicId,
      title: topic.title,
      track: sec ? sec.title : `${topic.grade} · ${topic.track}`,
      step: stepIndex,
      totalSteps: steps.length,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readyId, stepIndex]);
  const step = hasLesson ? steps[stepIndex] : null;
  const words = step ? step.say.split(' ') : [];

  const clearTimers = () => {
    clearInterval(timers.current.tick);
    clearTimeout(timers.current.next);
  };

  const stopAll = () => {
    lessonRef.current = false;
    setLessonOn(false);
    token.current += 1;
    clearTimers();
    if (supported) window.speechSynthesis.cancel();
    setSpeaking(false);
    setWordIdx(-1);
  };

  const speakStep = (i, onDone) => {
    if (!canSpeak) return;
    clearTimers();
    window.speechSynthesis.cancel();
    token.current += 1;
    const mine = token.current;

    const text = steps[i].say;
    const starts = [];
    let pos = 0;
    text.split(' ').forEach((w) => {
      starts.push(pos);
      pos += w.length + 1;
    });
    const count = starts.length;

    let boundarySeen = false;
    let est = 0;

    const u = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    u.voice =
      (cfg.voiceName !== 'auto' && voices.find((v) => v.name === cfg.voiceName)) ||
      voices.find((v) => v.lang === 'en-IN') ||
      voices.find((v) => v.lang.startsWith('en') && v.localService) ||
      voices.find((v) => v.lang.startsWith('en')) ||
      null;
    u.rate = cfg.voiceSpeed / 100;

    u.onboundary = (e) => {
      if (token.current !== mine) return;
      boundarySeen = true;
      let w = 0;
      while (w + 1 < count && starts[w + 1] <= e.charIndex) w += 1;
      setWordIdx(w);
    };
    u.onend = () => {
      if (token.current !== mine) return;
      clearInterval(timers.current.tick);
      setSpeaking(false);
      setWordIdx(-1);
      if (onDone) onDone();
    };
    u.onerror = () => {
      if (token.current !== mine) return;
      clearInterval(timers.current.tick);
      setSpeaking(false);
      setWordIdx(-1);
      lessonRef.current = false;
      setLessonOn(false);
    };

    setSpeaking(true);
    setWordIdx(0);
    timers.current.tick = setInterval(() => {
      if (boundarySeen) return;
      est = Math.min(est + 1, count - 1);
      setWordIdx(est);
    }, 380);

    setTimeout(() => {
      if (token.current === mine) window.speechSynthesis.speak(u);
    }, 60);
  };

  const playStep = (i) => {
    setStepIndex(i);
    speakStep(i, () => {
      if (!lessonRef.current) return;
      if (i < last && cfg.autoNext) {
        timers.current.next = setTimeout(() => {
          if (lessonRef.current) playStep(i + 1);
        }, 900);
      } else {
        lessonRef.current = false;
        setLessonOn(false);
      }
    });
  };

  const startLesson = () => {
    lessonRef.current = true;
    setLessonOn(true);
    playStep(stepIndex === last ? 0 : stepIndex);
  };

  const readThisStep = () => {
    lessonRef.current = false;
    setLessonOn(false);
    speakStep(stepIndex);
  };

  const goTo = (i) => {
    if (lessonRef.current) {
      playStep(i);
    } else {
      stopAll();
      setStepIndex(i);
    }
  };

  // full screen: the whole lesson (scene + explanation) goes full screen
  useEffect(() => {
    const onChange = () => setIsFs(document.fullscreenElement === labRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []);

  const toggleFs = () => {
    if (!canFullscreen || !labRef.current) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else labRef.current.requestFullscreen().catch(() => {});
  };

  useEffect(() => {
    return () => {
      lessonRef.current = false;
      token.current += 1;
      clearInterval(timers.current.tick);
      clearTimeout(timers.current.next);
      if (supported) window.speechSynthesis.cancel();
    };
  }, []);

  if (showGallery) {
    return (
      <>
        <div className="top">
          <div>
            <h1>{sec.title}</h1>
            <p>{sec.blurb}</p>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 16 }}>
          {sec.ids.map((id) => {
            const t = getTopic(id);
            if (!t) return null;
            const ready = t.steps && t.steps.length > 0 && !!sceneComponents[t.id];
            return (
              <Link
                key={id}
                to={`${base}?topic=${id}`}
                style={{
                  textDecoration: 'none',
                  color: 'inherit',
                  padding: 20,
                  borderRadius: 18,
                  border: '1px solid rgba(127,127,127,.28)',
                  background: 'rgba(127,127,127,.07)',
                  borderTop: `4px solid ${sec.color}`,
                  display: 'block',
                  opacity: ready ? 1 : 0.7,
                }}
              >
                <div style={{ fontSize: 18, fontWeight: 800, marginBottom: 6 }}>
                  {t.flagship && <span style={{ color: '#f59e0b', marginRight: 6 }}>★</span>}
                  {t.title}
                </div>
                <div style={{ fontSize: 13, opacity: 0.8, minHeight: 36 }}>
                  {t.summary || 'The 3D lesson is on its way.'}
                </div>
                <div style={{ marginTop: 12, fontSize: 12, fontWeight: 700, color: ready ? sec.color : 'inherit' }}>
                  {ready ? 'Start lesson →' : 'Coming soon'}
                </div>
              </Link>
            );
          })}
        </div>
      </>
    );
  }

  if (!hasLesson) {
    return (
      <>
        <div className="top">
          <div>
            <h1>{topic.title}</h1>
            <p>{sec ? sec.title : `${topic.grade} · ${topic.track}`}</p>
          </div>
        </div>
        <div className="lab-soon">
          <h3>This lesson is coming soon</h3>
          <p>We haven't built the 3D walkthrough for "{topic.title}" yet — it's on the list!</p>
          <Link to={sec ? base : '/science-lab?topic=atom'} className="btn-next" style={{ textDecoration: 'none', display: 'inline-block' }}>
            {sec ? '← All topics' : 'Try the Atom demo →'}
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="top">
        <div>
          <h1>{topic.title}</h1>
          <p>{sec ? sec.title : `${topic.grade} · ${topic.track}`}</p>
        </div>
        {sec && (
          <Link to={base} className="btn-cancel" style={{ textDecoration: 'none' }}>
            ← All topics
          </Link>
        )}
      </div>

      <div
        className="lab"
        ref={labRef}
        style={isFs ? { display: 'block', position: 'relative', width: '100vw', height: '100vh', background: '#0b1220' } : undefined}
      >
        <div className="lab-canvas" style={isFs ? { position: 'absolute', inset: 0, width: '100%', height: '100%', minHeight: 0 } : { position: 'relative' }}>
            <SceneComponent
            highlight={step.highlight}
            pointer={step.pointer}
            label={step.label}
            rotate={cfg.autoRotate && !lessonOn}
          />
          {!isFs && <div className="lab-hint">Click and drag to rotate · Scroll to zoom</div>}
          {canFullscreen && (
            <button
              onClick={toggleFs}
              title={isFs ? 'Exit full screen (Esc)' : 'Full screen'}
              style={{ position: 'absolute', top: 12, left: 12, zIndex: 5, padding: '6px 12px', borderRadius: 999, border: '2px solid rgba(255,255,255,.85)', background: 'rgba(15,25,45,.78)', color: '#fff', fontWeight: 800, fontSize: 13, cursor: 'pointer', backdropFilter: 'blur(4px)' }}
            >
              {isFs ? '✕ Exit full screen' : '⛶ Full screen'}
            </button>
          )}
          {isFs && (
            <button
              onClick={() => setCapOpen((o) => !o)}
              style={{ position: 'absolute', top: 52, left: 12, zIndex: 5, padding: '6px 12px', borderRadius: 999, border: '2px solid rgba(255,255,255,.85)', background: 'rgba(15,25,45,.78)', color: '#fff', fontWeight: 800, fontSize: 13, cursor: 'pointer', backdropFilter: 'blur(4px)' }}
            >
              {capOpen ? '▾ Hide explanation' : '▴ Show explanation'}
            </button>
          )}
        </div>

        <div
          className="lab-panel"
          style={
            isFs
              ? { position: 'absolute', right: narrow ? 10 : 16, left: narrow ? 10 : 'auto', bottom: narrow ? 10 : 16, width: narrow ? 'auto' : 'min(720px, calc(100% - 340px))', maxHeight: narrow ? '42vh' : '46vh', overflowY: 'auto', zIndex: 2147483000, padding: narrow ? 14 : 16, borderRadius: 18, background: narrow ? '#0c1626' : 'rgba(12,22,38,.9)', color: '#fff', backdropFilter: 'blur(6px)', boxShadow: '0 12px 30px rgba(0,0,0,.5)', display: capOpen ? 'block' : 'none' }
              : undefined
          }
        >
          <div className="lab-count">Step {stepIndex + 1} of {steps.length}</div>
          <h3>{step.title}</h3>

          <div className="teacher-box">
            <div className={speaking ? 'teacher talk' : 'teacher'}>
              <svg viewBox="0 0 48 48">
                <circle cx="24" cy="24" r="24" fill="#00c2a8" />
                <rect x="12" y="4" width="4" height="8" rx="2" fill="#142433" />
                <circle cx="14" cy="4" r="3" fill="#ffc93c" />
                <rect x="10" y="14" width="28" height="22" rx="8" fill="#142433" />
                <circle cx="18" cy="24" r="3.2" fill="#00c2a8" />
                <circle cx="30" cy="24" r="3.2" fill="#00c2a8" />
                <rect className="mouth" x="17" y="30" width="14" height="4" rx="2" fill="#00c2a8" />
              </svg>
            </div>
            <div className="bubble">
              <div className="who">Sci · your AI teacher</div>
              <p>
                {words.map((w, i) => (
                  <span
                    key={i}
                    className={speaking && cfg.highlight ? (i < wordIdx ? 'said' : i === wordIdx ? 'now' : 'next') : ''}
                  >
                    {w}{' '}
                  </span>
                ))}
              </p>
            </div>
          </div>

          {canSpeak ? (
            <div className="lab-controls">
              <button className={lessonOn ? 'play on' : 'play'} onClick={lessonOn ? stopAll : startLesson}>
                {lessonOn ? '■ Stop lesson' : '▶ Start guided lesson'}
              </button>
              {!lessonOn && (
                <button className="ghost" onClick={speaking ? stopAll : readThisStep}>
                  {speaking ? 'Stop' : 'Just this step'}
                </button>
              )}
            </div>
          ) : (
            <p style={{ marginTop: 14, fontSize: 13 }}>{supported ? 'Voice is turned off in Settings.' : "Audio isn't supported in this browser."}</p>
          )}

          <div className="lab-dots">
            {steps.map((s, i) => (
              <button
                key={s.title}
                className={i === stepIndex ? 'on' : ''}
                onClick={() => goTo(i)}
                aria-label={`Go to step ${i + 1}`}
              />
            ))}
          </div>

          <div className="lab-actions">
            <button className="btn-cancel" onClick={() => goTo(stepIndex - 1)} disabled={stepIndex === 0}>
              ← Back
            </button>
            <button className="btn-next" onClick={() => goTo(stepIndex + 1)} disabled={stepIndex === last}>
              Next →
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

export default ScienceLab;