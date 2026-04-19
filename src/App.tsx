import React, { useState, useEffect } from "react";
import { 
  BookOpen, 
  CheckCircle, 
  Play, 
  Download, 
  Database, 
  Zap, 
  Monitor, 
  User, 
  Video, 
  Loader2,
  ChevronRight,
  Globe,
  Mail,
  Shield,
  Keyboard,
  Trophy,
  RefreshCw,
  Clock,
  Target
} from "lucide-react";
import { motion } from "framer-motion";

// Type declarations
declare global {
  interface Window {
    YT: any;
    onYouTubeIframeAPIReady: () => void;
  }
}

// --- Types ---
interface User {
  name: string;
  email: string;
  token: string;
}

interface Lesson {
  id: string;
  title: string;
  duration: string;
  description: string;
  icon: any;
  type?: 'lesson' | 'typing';
  youtubeId?: string;
  youtubeId2?: string;
  youtubeQuery?: string;
}

interface SavedVideo {
  id: number;
  email: string;
  lesson_id: string;
  video_url: string;
  created_at: string;
}

interface TypingScore {
  id: number;
  wpm: number;
  accuracy: number;
  created_at: string;
}

// --- Constants ---
const LOCAL_PROGRESS_KEY = 'completedLessons';

const LESSONS: Lesson[] = [
  { id: '1', title: 'Introduction to Computers', duration: '12:00 MIN', description: 'Learn the basics of computer hardware and software.', icon: Monitor, youtubeId: 'fRv5rfHpkO4', youtubeQuery: 'black instructor teaching computer basics for beginners' },
  { id: '2', title: 'Internet & Web Browsing', duration: '10:00 MIN', description: 'Master the web, search engines, and browser safety.', icon: Globe, youtubeId: 'KIQUywRUQXQ', youtubeQuery: 'black instructor teaching internet safety' },
  { id: '3', title: 'Introduction to Networking', duration: '08:00 MIN', description: 'Discover networking basics, connection types, and safe online communication.', icon: Mail, youtubeId: 'N_gy_LoTQIg', youtubeQuery: 'black instructor networking basics' },
  { id: '4', title: 'Online Safety & Privacy', duration: '07:00 MIN', description: 'Protect your data and stay safe from online threats.', icon: Shield, youtubeId: 'aO858HyFbKI', youtubeQuery: 'online safety and privacy tips' },
  { id: '5', title: 'Typing Mastery', duration: 'Practice', description: 'Test your typing speed and accuracy with real-time feedback.', icon: Keyboard, type: 'typing' },
  { id: '6', title: 'Microsoft Word Basics', duration: '11:00 MIN', description: 'Learn essential Microsoft Word skills for creating and formatting documents.', icon: BookOpen, youtubeId: 'vG-tM8XaDjw', youtubeQuery: 'Microsoft Word tutorial for beginners' },
  { id: '7', title: 'Microsoft Excel Basics', duration: '14:00 MIN', description: 'Learn the core Excel skills needed for spreadsheets, formulas, and charts.', icon: Database, youtubeId: 'Uzok1-BOq7Q', youtubeId2: 'cyWqQ3G6hVs', youtubeQuery: 'Excel tutorial for beginners' },
  { id: '8', title: 'PowerPoint Mastery', duration: '20:00 MIN', description: 'Build powerful presentations with PowerPoint design, animation, and storytelling tips.', icon: Video, youtubeId: 'l5Ij7nUy9UQ', youtubeQuery: 'PowerPoint tutorial for beginners' },
  { id: '9', title: 'Computer Environment Mastery', duration: '15:00 MIN', description: 'Master your computer settings, file management, system optimization, and troubleshooting.', icon: Monitor, youtubeId: 'qOmJiN24npc', youtubeQuery: 'computer environment setup tutorial' },
  { id: '10', title: 'Basic Excel Formulas 2', duration: '18:00 MIN', description: 'Master advanced Excel formulas including VLOOKUP, IF statements, SUMIF, and data analysis functions.', icon: Database, youtubeId: 'gNlnWDa8Oqw', youtubeId2: 'cyWqQ3G6hVs', youtubeQuery: 'advanced Excel formulas tutorial' },
];

const TYPING_EXERCISES = [
  "Please review the attached report and update the budget forecast before the end of the day.",
  "Our team meeting is scheduled for Tuesday, so prepare the summary and send it to the project lead.",
  "Use the company portal to submit your expense forms and confirm receipt with your supervisor.",
  "Remember to use strong passwords, enable two-factor authentication, and keep your data private.",
  "Communication should be clear, concise, and professional when responding to clients and colleagues."
];

export default function App() {
  const defaultUser: User = { name: 'Guest Learner', email: 'guest@example.com', token: '' };
  const [user] = useState<User>(defaultUser);
  const [completedLessons, setCompletedLessons] = useState<string[]>([]);
  const [currentLesson, setCurrentLesson] = useState<Lesson | null>(LESSONS[0]);
  const [, setSavedVideos] = useState<SavedVideo[]>([]);
  const [typingScores, setTypingScores] = useState<TypingScore[]>([]);
  const [dbStatus, setDbStatus] = useState<{ status: string, mode: string, message?: string, debug?: any } | null>(null);
  const [isCheckingDb, setIsCheckingDb] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [currentVideoId, setCurrentVideoId] = useState<string | null>(null);

  // Typing Test State
  const [typingText, setTypingText] = useState("");
  const [typingInput, setTypingInput] = useState("");
  const [typingStartTime, setTypingStartTime] = useState<number | null>(null);
  const [, setTypingEndTime] = useState<number | null>(null);
  const [typingWpm, setTypingWpm] = useState(0);
  const [typingAccuracy, setTypingAccuracy] = useState(0);
  const [typingErrors, setTypingErrors] = useState(0);
  const [isTypingTestActive, setIsTypingTestActive] = useState(false);

  const loadLocalProgress = (): string[] => {
    const savedProgress = localStorage.getItem(LOCAL_PROGRESS_KEY);
    if (!savedProgress) return [];
    try {
      const parsed = JSON.parse(savedProgress);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  useEffect(() => {
    const localProgress = loadLocalProgress();

    if (localProgress.length) {
      setCompletedLessons(localProgress);
    }

    fetchProgress(user.email, localProgress);
    fetchVideos(user.email);
    fetchTypingScores(user.email);
    checkDbStatus();
  }, [user.email]);

  const checkDbStatus = async () => {
    setIsCheckingDb(true);
    try {
      const res = await fetch('/api/health');
      const data = await res.json();
      setDbStatus(data);
    } catch (err) {
      setDbStatus({ status: 'error', mode: 'unknown', message: 'Failed to reach server' });
    } finally {
      setIsCheckingDb(false);
    }
  };

  const fetchProgress = async (email: string, localProgress: string[] = []) => {
    const savedLocal = localProgress.length ? localProgress : loadLocalProgress();
    try {
      const res = await fetch(`/api/progress/${email}`);
      const data = await res.json();
      const serverProgress = Array.isArray(data.completedLessons) ? data.completedLessons : [];
      const mergedProgress = Array.from(new Set([...savedLocal, ...serverProgress]));
      setCompletedLessons(mergedProgress);
      localStorage.setItem(LOCAL_PROGRESS_KEY, JSON.stringify(mergedProgress));
    } catch (err) {
      console.error("Failed to fetch progress", err);
      setCompletedLessons(savedLocal);
    }
  };

  const fetchVideos = async (email: string) => {
    try {
      const res = await fetch(`/api/videos/${email}`);
      const data = await res.json();
      setSavedVideos(data.videos || []);
    } catch (err) {
      console.error("Failed to fetch videos", err);
    }
  };

  const getYouTubeSearchUrl = (lesson: Lesson) => {
    const query = lesson.youtubeQuery || lesson.title;
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
  };

  const fetchTypingScores = async (email: string) => {
    try {
      const res = await fetch(`/api/typing-scores/${email}`);
      const data = await res.json();
      setTypingScores(data.scores || []);
    } catch (err) {
      console.error("Failed to fetch typing scores", err);
    }
  };

  useEffect(() => {
    localStorage.setItem(LOCAL_PROGRESS_KEY, JSON.stringify(completedLessons));
  }, [completedLessons]);

  const toggleLesson = async (lessonId: string) => {
    const newCompleted = completedLessons.includes(lessonId)
      ? completedLessons.filter(id => id !== lessonId)
      : [...completedLessons, lessonId];

    setCompletedLessons(newCompleted);
    localStorage.setItem(LOCAL_PROGRESS_KEY, JSON.stringify(newCompleted));

    try {
      await fetch('/api/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user.email, completedLessons: newCompleted })
      });
    } catch (err) {
      console.error("Failed to save progress", err);
    }
  };

  // --- Typing Test Logic ---
  const startTypingTest = () => {
    const randomText = TYPING_EXERCISES[Math.floor(Math.random() * TYPING_EXERCISES.length)];
    setTypingText(randomText);
    setTypingInput("");
    setTypingStartTime(null);
    setTypingEndTime(null);
    setTypingWpm(0);
    setTypingAccuracy(0);
    setTypingErrors(0);
    setIsTypingTestActive(true);
  };

  const handleTypingChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const rawInput = e.target.value;
    const trimmedInput = rawInput.slice(0, typingText.length);

    if (!typingStartTime) {
      setTypingStartTime(Date.now());
    }

    setTypingInput(trimmedInput);

    const now = Date.now();
    const elapsedMs = typingStartTime ? now - typingStartTime : 1;
    let correctChars = 0;
    for (let i = 0; i < trimmedInput.length; i++) {
      if (trimmedInput[i] === typingText[i]) {
        correctChars++;
      }
    }

    const minutes = Math.max(elapsedMs / 60000, 0.01);
    const wpm = Math.round((correctChars / 5) / minutes);
    const accuracy = Math.max(0, Math.round((correctChars / typingText.length) * 100));
    const errors = trimmedInput.length - correctChars;

    setTypingWpm(wpm);
    setTypingAccuracy(accuracy);
    setTypingErrors(errors);

    if (trimmedInput === typingText) {
      const endTime = Date.now();
      setTypingEndTime(endTime);
      calculateTypingResults(endTime);
    }
  };

  const calculateTypingResults = async (endTime: number) => {
    if (!typingStartTime) return;

    let correctChars = 0;
    for (let i = 0; i < typingInput.length; i++) {
      if (typingInput[i] === typingText[i]) {
        correctChars++;
      }
    }

    const timeInMinutes = Math.max((endTime - typingStartTime) / 60000, 0.01);
    const wpm = Math.round((correctChars / 5) / timeInMinutes);
    const accuracy = Math.max(0, Math.round((correctChars / typingText.length) * 100));

    setTypingWpm(wpm);
    setTypingAccuracy(accuracy);
    setIsTypingTestActive(false);

    try {
      await fetch("/api/typing-score", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: user.email,
          wpm,
          accuracy
        })
      });
      fetchTypingScores(user.email);
      
      if (currentLesson?.type === 'typing') {
        toggleLesson(currentLesson.id);
      }
    } catch (err) {
      console.error("Failed to save typing score", err);
    }
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 font-sans selection:bg-blue-500/30">
      {/* Navigation */}
      <nav className="border-b border-neutral-800 bg-neutral-950/50 backdrop-blur-xl sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
              <BookOpen className="text-white w-5 h-5" />
            </div>
            <span className="font-bold text-lg tracking-tight">Digital Skills</span>
          </div>
          
          <div className="flex items-center gap-4">
            {dbStatus && (
              <div className={`hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-medium ${
                dbStatus.status === 'ok' 
                  ? 'bg-green-500/10 border-green-500/30 text-green-500' 
                  : 'bg-red-500/10 border-red-500/30 text-red-500'
              }`}>
                <Database className="w-3 h-3" />
                <span>{dbStatus.mode === 'rds' ? 'RDS Connected' : 'In-Memory Mode'}</span>
              </div>
            )}
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-neutral-900 rounded-full border border-neutral-800">
              <User className="w-4 h-4 text-neutral-500" />
              <span className="text-sm font-medium">{user.name}</span>
            </div>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Left Column: Course Content */}
          <div className="lg:col-span-4 space-y-6">
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6">
              <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
                <BookOpen className="text-blue-500 w-5 h-5" />
                Course Content
              </h2>
              <div className="space-y-3">
                {LESSONS.map((lesson, idx) => (
                  <button
                    key={lesson.id}
                    onClick={() => {
                      setCurrentLesson(lesson);
                      setVideoError(false);
                      setCurrentVideoId(lesson.youtubeId || null);
                    }}
                    className={`w-full flex items-center gap-4 p-4 rounded-xl border transition-all text-left group ${
                      currentLesson?.id === lesson.id 
                        ? 'bg-blue-600/10 border-blue-500/50' 
                        : 'bg-neutral-800/50 border-neutral-800 hover:border-neutral-700'
                    }`}
                  >
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                      currentLesson?.id === lesson.id ? 'bg-blue-600 text-white' : 'bg-neutral-800 text-neutral-400'
                    }`}>
                      {idx + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`font-semibold truncate ${currentLesson?.id === lesson.id ? 'text-white' : 'text-neutral-300'}`}>
                        {lesson.title}
                      </p>
                      <p className="text-xs text-neutral-500 uppercase tracking-wider">{lesson.duration}</p>
                    </div>
                    {completedLessons.includes(lesson.id) && (
                      <CheckCircle className="w-5 h-5 text-green-500 shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            {dbStatus?.status === 'error' && (
              <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-6">
                <div className="flex items-center gap-2 text-red-500 font-bold mb-2">
                  <Shield className="w-5 h-5" />
                  Database Connection Error
                </div>
                <p className="text-sm text-neutral-400 mb-4">
                  The application is unable to reach your RDS instance. Using in-memory storage for now.
                </p>
                <div className="space-y-2 text-xs text-neutral-500 bg-neutral-950 p-4 rounded-xl border border-neutral-800 overflow-x-auto">
                  <p className="font-bold text-neutral-400 uppercase tracking-widest mb-1">Troubleshooting:</p>
                  <p>1. In AWS RDS Console, set "Publicly Accessible" to Yes.</p>
                  <p>2. In Security Group, allow Port 3306 from 0.0.0.0/0.</p>
                  <p>3. Verify DB_HOST and DB_PORT in your environment variables.</p>
                </div>
                <button 
                  onClick={checkDbStatus}
                  disabled={isCheckingDb}
                  className="mt-4 w-full py-2 bg-neutral-800 hover:bg-neutral-700 rounded-xl text-sm font-medium transition-colors flex items-center justify-center gap-2"
                >
                  {isCheckingDb ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                  Retry Connection
                </button>
              </div>
            )}

            {/* Progress Stats */}
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6">
              <h3 className="text-sm font-medium text-neutral-500 uppercase tracking-wider mb-4">Your Progress</h3>
              <div className="flex items-end justify-between mb-2">
                <span className="text-3xl font-bold">{Math.round((completedLessons.length / LESSONS.length) * 100)}%</span>
                <span className="text-neutral-500 text-sm">{completedLessons.length} of {LESSONS.length} lessons</span>
              </div>
              <div className="w-full bg-neutral-800 h-2 rounded-full overflow-hidden">
                <motion.div 
                  initial={{ width: 0 }}
                  animate={{ width: `${(completedLessons.length / LESSONS.length) * 100}%` }}
                  className="h-full bg-blue-600"
                />
              </div>
            </div>
          </div>

          {/* Right Column: Lesson Detail */}
          <div className="lg:col-span-8 space-y-6">
            {currentLesson ? (
              <motion.div 
                key={currentLesson.id}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                className="bg-neutral-900 border border-neutral-800 rounded-3xl overflow-hidden"
              >
                {currentLesson.type === 'typing' ? (
                  <div className="p-8">
                    <div className="flex items-center justify-between mb-8">
                      <div>
                        <h1 className="text-3xl font-bold text-white mb-2">Typing Mastery</h1>
                        <p className="text-neutral-400">Improve your speed and accuracy with interactive exercises.</p>
                      </div>
                      <Keyboard className="w-12 h-12 text-blue-500 opacity-20" />
                    </div>

                    {!isTypingTestActive && typingWpm === 0 ? (
                      <div className="bg-neutral-800/50 border border-neutral-700 rounded-2xl p-12 text-center">
                        <Trophy className="w-16 h-16 text-yellow-500 mx-auto mb-6 opacity-20" />
                        <h3 className="text-xl font-bold text-white mb-4">Ready to test your skills?</h3>
                        <p className="text-neutral-400 mb-8 max-w-md mx-auto">
                          Click the button below to start a typing exercise. We'll track your Words Per Minute (WPM) and accuracy.
                        </p>
                        <button 
                          onClick={startTypingTest}
                          className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-8 py-4 rounded-xl shadow-lg shadow-blue-600/20 transition-all flex items-center gap-2 mx-auto"
                        >
                          <Play className="w-5 h-5" /> Start Exercise
                        </button>
                      </div>
                    ) : isTypingTestActive ? (
                      <div className="space-y-6">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          <div className="bg-neutral-800/50 border border-neutral-700 rounded-2xl p-4 text-center">
                            <p className="text-xs uppercase tracking-widest text-neutral-500 mb-2">Live WPM</p>
                            <p className="text-3xl font-bold text-white">{typingWpm}</p>
                          </div>
                          <div className="bg-neutral-800/50 border border-neutral-700 rounded-2xl p-4 text-center">
                            <p className="text-xs uppercase tracking-widest text-neutral-500 mb-2">Accuracy</p>
                            <p className="text-3xl font-bold text-white">{typingAccuracy}%</p>
                          </div>
                          <div className="bg-neutral-800/50 border border-neutral-700 rounded-2xl p-4 text-center">
                            <p className="text-xs uppercase tracking-widest text-neutral-500 mb-2">Errors</p>
                            <p className="text-3xl font-bold text-red-500">{typingErrors}</p>
                          </div>
                        </div>
                        <div className="bg-neutral-950 p-6 rounded-2xl border border-neutral-800 font-mono text-xl leading-relaxed select-none">
                          {typingText.split("").map((char, idx) => {
                            let color = "text-neutral-600";
                            if (idx < typingInput.length) {
                              color = typingInput[idx] === char ? "text-green-500" : "text-red-500";
                            }
                            return <span key={idx} className={color}>{char}</span>;
                          })}
                        </div>
                        <textarea
                          autoFocus
                          value={typingInput}
                          onChange={handleTypingChange}
                          className="w-full bg-neutral-800 border border-neutral-700 rounded-2xl p-6 text-white font-mono text-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all h-36 resize-none"
                          placeholder="Start typing here..."
                        />
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between text-neutral-500 text-sm gap-3">
                          <div className="flex items-center gap-2">
                            <Clock className="w-4 h-4" />
                            <span>Timer starts on first keypress</span>
                          </div>
                          <button 
                            onClick={startTypingTest}
                            className="hover:text-white transition-colors flex items-center gap-1"
                          >
                            <RefreshCw className="w-4 h-4" /> Reset
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-8">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                          <div className="bg-neutral-800/50 border border-neutral-700 rounded-2xl p-8 text-center">
                            <Zap className="w-8 h-8 text-blue-500 mx-auto mb-4" />
                            <p className="text-neutral-500 text-sm uppercase tracking-widest mb-1">Typing Speed</p>
                            <h4 className="text-5xl font-bold text-white">{typingWpm} <span className="text-xl text-neutral-500">WPM</span></h4>
                          </div>
                          <div className="bg-neutral-800/50 border border-neutral-700 rounded-2xl p-8 text-center">
                            <Target className="w-8 h-8 text-green-500 mx-auto mb-4" />
                            <p className="text-neutral-500 text-sm uppercase tracking-widest mb-1">Accuracy</p>
                            <h4 className="text-5xl font-bold text-white">{typingAccuracy}<span className="text-xl text-neutral-500">%</span></h4>
                          </div>
                        </div>
                        <div className="flex justify-center gap-4">
                          <button 
                            onClick={startTypingTest}
                            className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-8 py-4 rounded-xl shadow-lg shadow-blue-600/20 transition-all flex items-center gap-2"
                          >
                            <RefreshCw className="w-5 h-5" /> Try Again
                          </button>
                        </div>
                      </div>
                    )}

                    {typingScores.length > 0 && (
                      <div className="mt-12">
                        <h3 className="text-sm font-medium text-neutral-500 uppercase tracking-wider mb-4">Your Top Scores</h3>
                        <div className="space-y-2">
                          {typingScores.slice(0, 5).map((score) => (
                            <div key={score.id} className="bg-neutral-800/30 border border-neutral-800 rounded-xl p-4 flex items-center justify-between">
                              <div className="flex items-center gap-4">
                                <div className="w-10 h-10 bg-neutral-800 rounded-lg flex items-center justify-center">
                                  <Trophy className="w-5 h-5 text-yellow-500" />
                                </div>
                                <div>
                                  <p className="font-bold text-white">{score.wpm} WPM</p>
                                  <p className="text-xs text-neutral-500">{new Date(score.created_at).toLocaleDateString()}</p>
                                </div>
                              </div>
                              <div className="text-right">
                                <p className="text-sm font-medium text-green-500">{score.accuracy}% Accuracy</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="aspect-video bg-neutral-800 rounded-t-3xl overflow-hidden">
                      {!currentLesson.youtubeId ? (
                        <div className="w-full h-full flex flex-col items-center justify-center bg-neutral-900 p-8 text-center">
                          <Video className="w-16 h-16 text-neutral-600 mb-4" />
                          <h3 className="text-xl font-bold text-white mb-2">Video Content</h3>
                          <p className="text-neutral-400 mb-6">Watch related tutorials on YouTube</p>
                          <button
                            onClick={() => window.open(getYouTubeSearchUrl(currentLesson), '_blank')}
                            className="bg-blue-600 hover:bg-blue-500 text-white font-semibold px-6 py-3 rounded-xl transition-all"
                          >
                            Search YouTube
                          </button>
                        </div>
                      ) : (
                        <iframe
                          key={currentVideoId || currentLesson.youtubeId}
                          width="100%"
                          height="100%"
                          src={`https://www.youtube.com/embed/${currentVideoId || currentLesson.youtubeId}?autoplay=1&modestbranding=1&rel=0`}
                          title={currentLesson.title}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                          className="w-full h-full"
                          onError={() => setVideoError(true)}
                        />
                      )}
                    </div>

                    <div className="p-8">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                        <div>
                          <div className="flex items-center gap-2 text-blue-500 text-sm font-semibold uppercase tracking-widest mb-1">
                            <span>Lesson {LESSONS.indexOf(currentLesson) + 1} of {LESSONS.length}</span>
                            <ChevronRight className="w-4 h-4" />
                            <span>{currentLesson.duration}</span>
                          </div>
                          <h1 className="text-3xl font-bold text-white">{currentLesson.title}</h1>
                        </div>
                        <button 
                          onClick={() => toggleLesson(currentLesson.id)}
                          className={`flex items-center gap-2 px-6 py-3 rounded-xl font-semibold transition-all ${
                            completedLessons.includes(currentLesson.id)
                              ? 'bg-green-600/20 text-green-500 border border-green-500/30'
                              : 'bg-white text-black hover:bg-neutral-200'
                          }`}
                        >
                          {completedLessons.includes(currentLesson.id) ? (
                            <><CheckCircle className="w-5 h-5" /> Completed</>
                          ) : (
                            'Mark as Complete'
                          )}
                        </button>
                      </div>

                      <p className="text-neutral-400 text-lg leading-relaxed mb-8">
                        {currentLesson.description}
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <button 
                          onClick={() => window.open(getYouTubeSearchUrl(currentLesson), '_blank')}
                          className="flex items-center justify-center gap-3 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 p-4 rounded-2xl transition-all group"
                        >
                          <div className="w-10 h-10 bg-blue-600/20 rounded-lg flex items-center justify-center group-hover:bg-blue-600/30 transition-colors">
                            <Video className="text-blue-500 w-5 h-5" />
                          </div>
                          <div className="text-left">
                            <p className="font-semibold text-white">Watch on YouTube</p>
                            <p className="text-xs text-neutral-500">Open a top video for this lesson</p>
                          </div>
                        </button>

                        {currentLesson.youtubeId2 && (
                          <button 
                            onClick={() => {
                              const nextVideoId = currentVideoId === currentLesson.youtubeId 
                                ? currentLesson.youtubeId2 
                                : currentLesson.youtubeId;
                              setCurrentVideoId(nextVideoId || null);
                            }}
                            className="flex items-center justify-center gap-3 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 p-4 rounded-2xl transition-all group"
                          >
                            <div className="w-10 h-10 bg-blue-600/20 rounded-lg flex items-center justify-center group-hover:bg-blue-600/30 transition-colors">
                              <Video className="text-blue-500 w-5 h-5" />
                            </div>
                            <div className="text-left">
                              <p className="font-semibold text-white">
                                {currentVideoId === currentLesson.youtubeId ? 'Watch alternate video' : 'Watch main video'}
                              </p>
                              <p className="text-xs text-neutral-500">
                                {currentVideoId === currentLesson.youtubeId ? 'Another tutorial for this lesson' : 'Switch back to main tutorial'}
                              </p>
                            </div>
                          </button>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </motion.div>
            ) : (
              <div className="h-full min-h-[400px] bg-neutral-900 border border-neutral-800 rounded-3xl flex flex-col items-center justify-center p-8 text-center">
                <div className="w-20 h-20 bg-neutral-800 rounded-3xl flex items-center justify-center mb-6">
                  <Play className="text-neutral-600 w-10 h-10 ml-1" />
                </div>
                <h2 className="text-2xl font-bold text-white mb-2">Ready to start learning?</h2>
                <p className="text-neutral-500 max-w-md">Select a lesson from the sidebar to begin your journey.</p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}