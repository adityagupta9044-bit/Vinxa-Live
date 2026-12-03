import React, { useState, useEffect, useRef } from "react";
import {
  Mic,
  MicOff,
  Video as VideoIcon,
  VideoOff,
  Square,
  Pause,
  Play,
  Share2,
  FileText,
  Search,
  Sparkles,
  Users,
  Clock,
  CheckCircle2,
  AlertCircle,
  Download,
  Copy,
  Trash2,
  ArrowLeft,
  Monitor,
  Send,
  Plus,
  HelpCircle,
  ExternalLink,
  Shield,
  Settings,
  ChevronRight,
  Bookmark,
  Zap,
  BarChart3,
  Calendar,
  Check,
  RefreshCw,
  MessageSquare,
  X,
  Sun,
  Moon,
  Smartphone,
  Laptop,
  Tablet,
  Radio,
  Wifi,
  Cast,
  StopCircle,
  Maximize2,
  MessageSquareText,
  Volume2,
  Lock,
  User,
  Mail,
  LogOut,
  Key
} from "lucide-react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential
} from "firebase/auth";
import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  onSnapshot
} from "firebase/firestore";
import { logEvent } from "firebase/analytics";
import {
  auth,
  db,
  googleProvider,
  getFirebaseAnalytics,
  OperationType,
  handleFirestoreError
} from "./firebase";

interface UserAccount {
  uid: string;
  username: string;
  email: string;
  createdAt: string;
}

interface TranscriptItem {
  id: string;
  speaker: string;
  text: string;
  timestamp: string;
  isAiNote?: boolean;
}

interface ActionItem {
  id: string;
  task: string;
  assignee: string;
  deadline: string;
  completed: boolean;
}

interface ConnectedDevice {
  id: string;
  name: string;
  type: "mobile" | "laptop" | "tablet";
  status: "connected" | "syncing" | "muted";
  battery?: string;
}

interface MeetingRecord {
  id: string;
  title: string;
  date: string;
  duration: string;
  participants: string[];
  transcript: TranscriptItem[];
  summary: string;
  keyTopics: string[];
  decisions: string[];
  actionItems: ActionItem[];
  sentiment: string;
}

const PRESET_MEETINGS: MeetingRecord[] = [
  {
    id: "preset-1",
    title: "Vinxa Live - Hackathon Architecture & Feature Sync",
    date: "2026-12-02 10:30 AM",
    duration: "14m 25s",
    participants: ["Aditya (Lead Dev)", "Priya (AI Engineer)", "Rahul (UI/UX Designer)", "Neha (Product Manager)"],
    transcript: [
      { id: "t1", speaker: "Neha (Product Manager)", text: "Good morning team! Let's review the final feature set for Vinxa Live before our hackathon submission.", timestamp: "10:30:12" },
      { id: "t2", speaker: "Aditya (Lead Dev)", text: "Morning! The secure login portal with Firebase authentication is fully operational.", timestamp: "10:30:45" },
      { id: "t3", speaker: "Rahul (UI/UX Designer)", text: "The login portal UI looks exceptionally sleek in both light and dark modes.", timestamp: "10:31:20" },
      { id: "t4", speaker: "Priya (AI Engineer)", text: "And meeting records are securely synced to Cloud Firestore.", timestamp: "10:32:05" }
    ],
    summary: "Comprehensive review of Vinxa Live's Firebase authentication portal, real-time transcription, and cloud meeting management features.",
    keyTopics: ["Firebase Authentication", "Cloud Firestore Sync", "Real-Time Transcription", "Account Management"],
    decisions: [
      "Approved Firebase Email/Password and Google Sign-In authentication.",
      "Confirmed Cloud Firestore persistence for meeting transcripts and summaries."
    ],
    actionItems: [
      { id: "a1", task: "Verify login persistence across sessions", assignee: "Aditya", deadline: "Today, 2:00 PM", completed: true },
      { id: "a2", task: "Prepare hackathon demo script", assignee: "Neha", deadline: "Today, 4:00 PM", completed: false }
    ],
    sentiment: "Productive"
  }
];

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; errorMessage: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, errorMessage: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 text-center">
            <AlertCircle className="w-10 h-10 text-rose-400 mx-auto" />
            <h2 className="text-lg font-bold">Something went wrong</h2>
            <p className="text-xs text-slate-400 break-words">{this.state.errorMessage}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function VinxaApp() {
  // Auth state (Firebase Auth)
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [signupUsername, setSignupUsername] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupConfirm, setSignupConfirm] = useState("");
  const [authError, setAuthError] = useState("");

  // Account Settings Modal
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [updateUsername, setUpdateUsername] = useState("");
  const [currentPasswordInput, setCurrentPasswordInput] = useState("");
  const [newPasswordInput, setNewPasswordInput] = useState("");
  const [settingsError, setSettingsError] = useState("");
  const [settingsSuccess, setSettingsSuccess] = useState("");
  const [firestoreNotice, setFirestoreNotice] = useState("");

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem("vinxa_dark_mode");
    return saved ? JSON.parse(saved) : true;
  });

  useEffect(() => {
    localStorage.setItem("vinxa_dark_mode", JSON.stringify(darkMode));
  }, [darkMode]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        const displayUsername = fbUser.displayName || fbUser.email?.split("@")[0] || "User";
        const account: UserAccount = {
          uid: fbUser.uid,
          username: displayUsername,
          email: fbUser.email || "",
          createdAt: fbUser.metadata.creationTime || new Date().toLocaleDateString()
        };
        setCurrentUser(account);
        setUpdateUsername(account.username);
        setParticipants((prev) => {
          const filtered = prev.filter((p) => !p.endsWith("(Host)"));
          return [`${account.username} (Host)`, ...filtered];
        });

        try {
          await setDoc(
            doc(db, "users", fbUser.uid),
            {
              uid: fbUser.uid,
              username: displayUsername,
              email: fbUser.email || "",
              updatedAt: new Date().toISOString()
            },
            { merge: true }
          );
          setFirestoreNotice("");
        } catch (error) {
          console.warn("Unable to sync user profile to Firestore:", error);
        }
      } else {
        setCurrentUser(null);
      }
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Navigation & View State
  const [currentView, setCurrentView] = useState<"dashboard" | "live" | "review" | "history">("dashboard");
  const [meetings, setMeetings] = useState<MeetingRecord[]>(PRESET_MEETINGS);
  const [selectedMeeting, setSelectedMeeting] = useState<MeetingRecord | null>(null);

  // Live Meeting State
  const [meetingTitle, setMeetingTitle] = useState("Vinxa Live Conference - " + new Date().toLocaleDateString());
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioSource, setAudioSource] = useState<"microphone" | "tab" | "simulation">("microphone");
  
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [activeTabPanel, setActiveTabPanel] = useState<"transcript" | "ai" | "participants">("transcript");

  const [isSharingTab, setIsSharingTab] = useState(false);
  const [sharedStream, setSharedStream] = useState<MediaStream | null>(null);
  const sharedVideoRef = useRef<HTMLVideoElement>(null);

  const [connectedDevices, setConnectedDevices] = useState<ConnectedDevice[]>([
    { id: "dev-1", name: "Host Device", type: "laptop", status: "connected", battery: "98%" },
    { id: "dev-2", name: "Priya Sharma", type: "tablet", status: "connected", battery: "89%" },
    { id: "dev-3", name: "Mobile Peer", type: "mobile", status: "connected", battery: "84%" }
  ]);
  const [showDeviceModal, setShowDeviceModal] = useState(false);
  const [newDeviceCode, setNewDeviceCode] = useState("");

  const [participants, setParticipants] = useState<string[]>([
    currentUser ? `${currentUser.username} (Host)` : "You (Host)",
    "Priya Sharma",
    "Alex Chen"
  ]);
  const [newParticipantName, setNewParticipantName] = useState("");
  const [showAddParticipant, setShowAddParticipant] = useState(false);

  const [transcript, setTranscript] = useState<TranscriptItem[]>([]);
  const [aiSummaryPreview, setAiSummaryPreview] = useState<string>("AI intelligence synthesizing live conversation...");
  const [liveActionItems, setLiveActionItems] = useState<string[]>([
    "Review live decisions",
    "Track action items automatically"
  ]);

  const [qaQuestion, setQaQuestion] = useState("");
  const [qaAnswer, setQaAnswer] = useState("");
  const [qaLoading, setQaLoading] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [filterSentiment, setFilterSentiment] = useState("All");
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareLinkCopied, setShareLinkCopied] = useState(false);
  const [pairLinkCopied, setPairLinkCopied] = useState(false);

  const timerRef = useRef<any>(null);
  const simulationIntervalRef = useRef<any>(null);
  const recognitionRef = useRef<any>(null);
  const transcriptEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!authReady || !currentUser) {
      setMeetings(PRESET_MEETINGS);
      return;
    }

    const meetingsQuery = query(
      collection(db, "meetings"),
      where("ownerId", "==", currentUser.uid)
    );

    const unsubscribe = onSnapshot(
      meetingsQuery,
      (snapshot) => {
        const docs: (MeetingRecord & { createdAtMs?: number })[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: data.title || "Untitled Meeting",
            date: data.date || "",
            duration: data.duration || "00:00",
            participants: Array.isArray(data.participants) ? data.participants : [],
            transcript: Array.isArray(data.transcript) ? data.transcript : [],
            summary: data.summary || "",
            keyTopics: Array.isArray(data.keyTopics) ? data.keyTopics : [],
            decisions: Array.isArray(data.decisions) ? data.decisions : [],
            actionItems: Array.isArray(data.actionItems) ? data.actionItems : [],
            sentiment: data.sentiment || "Productive",
            createdAtMs: typeof data.createdAtMs === "number" ? data.createdAtMs : 0
          };
        });
        docs.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setMeetings(docs.length > 0 ? docs : PRESET_MEETINGS);
        setFirestoreNotice("");
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, "meetings");
        } catch (err) {
          setFirestoreNotice(
            "Firestore sync requires security rules allowing authenticated users to read/write their own meetings."
          );
        }
      }
    );

    return () => unsubscribe();
  }, [authReady, currentUser]);

  useEffect(() => {
    if (currentView === "live") {
      transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [transcript, currentView]);

  useEffect(() => {
    if (sharedVideoRef.current && sharedStream) {
      sharedVideoRef.current.srcObject = sharedStream;
    }
  }, [sharedStream]);

  useEffect(() => {
    if (isRecording && !isPaused) {
      timerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [isRecording, isPaused]);

  const formatTime = (totalSecs: number) => {
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  // Firebase Auth Handlers
  const formatFirebaseAuthError = (err: any) => {
    const code = err?.code || "";
    if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
      return "Invalid email or password.";
    }
    if (code === "auth/email-already-in-use") {
      return "An account with this email already exists.";
    }
    if (code === "auth/weak-password") {
      return "Password must be at least 6 characters long.";
    }
    if (code === "auth/invalid-email") {
      return "Please enter a valid email address.";
    }
    if (code === "auth/operation-not-allowed") {
      return "This sign-in provider is not enabled yet in your Firebase Console (Authentication > Sign-in method).";
    }
    if (code === "auth/popup-closed-by-user") {
      return "Sign-in popup was closed before completing.";
    }
    return err?.message || "Authentication failed. Please try again.";
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");

    if (!signupUsername.trim()) {
      setAuthError("Please enter a username.");
      return;
    }
    if (!signupEmail.trim() || !signupEmail.includes("@")) {
      setAuthError("Please enter a valid email address.");
      return;
    }
    if (signupPassword.length < 6) {
      setAuthError("Password must be at least 6 characters long.");
      return;
    }
    if (signupPassword !== signupConfirm) {
      setAuthError("Passwords do not match.");
      return;
    }

    setAuthBusy(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, signupEmail.trim(), signupPassword);
      await updateProfile(cred.user, { displayName: signupUsername.trim() });
      const analytics = getFirebaseAnalytics();
      if (analytics) {
        logEvent(analytics, "sign_up", { method: "email" });
      }
      setCurrentUser({
        uid: cred.user.uid,
        username: signupUsername.trim(),
        email: cred.user.email || signupEmail.trim(),
        createdAt: new Date().toLocaleDateString()
      });
    } catch (err: any) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");

    if (!loginEmail.trim() || !loginEmail.includes("@")) {
      setAuthError("Please enter a valid email address.");
      return;
    }
    if (!loginPassword) {
      setAuthError("Please enter your password.");
      return;
    }

    setAuthBusy(true);
    try {
      await signInWithEmailAndPassword(auth, loginEmail.trim(), loginPassword);
      const analytics = getFirebaseAnalytics();
      if (analytics) {
        logEvent(analytics, "login", { method: "email" });
      }
    } catch (err: any) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError("");
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      const analytics = getFirebaseAnalytics();
      if (analytics) {
        logEvent(analytics, "login", { method: "google" });
      }
    } catch (err: any) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleUpdateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsError("");
    setSettingsSuccess("");

    if (!currentUser || !auth.currentUser) return;

    if (!updateUsername.trim()) {
      setSettingsError("Username cannot be empty.");
      return;
    }

    try {
      if (newPasswordInput) {
        if (newPasswordInput.length < 6) {
          setSettingsError("New password must be at least 6 characters.");
          return;
        }
        if (!currentPasswordInput) {
          setSettingsError("Current password is required to set a new password.");
          return;
        }
        if (auth.currentUser.email) {
          const credential = EmailAuthProvider.credential(auth.currentUser.email, currentPasswordInput);
          await reauthenticateWithCredential(auth.currentUser, credential);
        }
        await updatePassword(auth.currentUser, newPasswordInput);
      }

      await updateProfile(auth.currentUser, { displayName: updateUsername.trim() });

      try {
        await setDoc(
          doc(db, "users", currentUser.uid),
          {
            uid: currentUser.uid,
            username: updateUsername.trim(),
            email: currentUser.email,
            updatedAt: new Date().toISOString()
          },
          { merge: true }
        );
      } catch (fsErr) {
        try {
          handleFirestoreError(fsErr, OperationType.WRITE, `users/${currentUser.uid}`);
        } catch {
          // Non-fatal if rules aren't deployed yet; Firebase Auth profile is updated
        }
      }

      setCurrentUser({
        ...currentUser,
        username: updateUsername.trim()
      });
      setSettingsSuccess("Account updated successfully!");
      setCurrentPasswordInput("");
      setNewPasswordInput("");
    } catch (err: any) {
      setSettingsError(formatFirebaseAuthError(err));
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setCurrentUser(null);
    setCurrentView("dashboard");
  };

  // Tab sharing
  const startTabSharing = async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: "browser" } as any,
        audio: true,
      });
      setSharedStream(stream);
      setIsSharingTab(true);
      setAudioSource("tab");

      stream.getVideoTracks()[0].onended = () => {
        stopTabSharing();
      };

      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setTranscript(prev => [
        ...prev,
        {
          id: "tab-share-" + Date.now(),
          speaker: "System",
          text: "Browser tab / screen sharing started live in conference room.",
          timestamp: timeStr,
          isAiNote: true
        }
      ]);
    } catch (err) {
      console.warn("Tab sharing canceled or blocked:", err);
    }
  };

  const stopTabSharing = () => {
    if (sharedStream) {
      sharedStream.getTracks().forEach(track => track.stop());
      setSharedStream(null);
    }
    setIsSharingTab(false);
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setTranscript(prev => [
      ...prev,
      {
        id: "tab-stop-" + Date.now(),
        speaker: "System",
        text: "Browser tab / screen sharing stopped.",
        timestamp: timeStr,
        isAiNote: true
      }
    ]);
  };

  const startLiveMeeting = () => {
    setIsRecording(true);
    setIsPaused(false);
    setRecordingSeconds(0);
    setTranscript([
      {
        id: "start-" + Date.now(),
        speaker: "System",
        text: "Live conference room started successfully with multi-device peer audio sync.",
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        isAiNote: true
      }
    ]);
    setAiSummaryPreview("Vinxa Live AI is actively listening and synthesizing conference conversation...");
    setCurrentView("live");

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      try {
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = "en-US";

        recognition.onresult = (event: any) => {
          let final = "";
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
              final += event.results[i][0].transcript;
            }
          }
          if (final.trim()) {
            const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            setTranscript((prev) => [
              ...prev,
              {
                id: Date.now().toString(),
                speaker: currentUser ? currentUser.username : "You (Host)",
                text: final.trim(),
                timestamp: timeStr
              }
            ]);
          }
        };

        recognition.start();
        recognitionRef.current = recognition;
      } catch (e) {
        console.warn("Speech API start failed:", e);
      }
    }

    const simulatedPhrases = [
      { speaker: "Priya Sharma", text: "Let's walk through the architecture diagram I'm sharing on the tab." },
      { speaker: "Alex Chen", text: "The latency on the WebSocket pipeline looks exceptionally low." },
      { speaker: currentUser ? currentUser.username : "You (Host)", text: "Awesome. Let's make sure the action items are auto-saved." },
      { speaker: "Priya Sharma", text: "Gemini AI is already parsing the transcript and generating decisions." }
    ];

    let simIndex = 0;
    simulationIntervalRef.current = setInterval(() => {
      if (!isPaused && simIndex < simulatedPhrases.length) {
        const item = simulatedPhrases[simIndex++];
        const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        setTranscript((prev) => [
          ...prev,
          {
            id: "sim-" + Date.now() + "-" + simIndex,
            speaker: item.speaker,
            text: item.text,
            timestamp: timeStr
          }
        ]);
        
        if (simIndex === 2) {
          setAiSummaryPreview("Discussion focused on WebSocket pipeline latency and architecture verification.");
          setLiveActionItems(prev => [...prev, "Verify WebSocket latency benchmarks"]);
        } else if (simIndex === 4) {
          setAiSummaryPreview("All team members synchronized. AI intelligence compiling meeting deliverables.");
          setLiveActionItems(prev => [...prev, "Finalize deliverables list"]);
        }
      }
    }, 7000);
  };

  const stopRecording = async () => {
    setIsRecording(false);
    setIsPaused(false);
    if (isSharingTab) {
      stopTabSharing();
    }
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch (e) {}
    }
    if (simulationIntervalRef.current) {
      clearInterval(simulationIntervalRef.current);
    }

    const finalTranscript = transcript.length > 0 ? transcript : [
      { id: "d1", speaker: currentUser ? currentUser.username : "You", text: "Meeting concluded successfully.", timestamp: new Date().toLocaleTimeString() }
    ];

    let aiResult = {
      summary: "Vinxa Live conference session successfully recorded and transcribed. Participants reviewed architecture diagrams, evaluated WebSocket latency, and logged action items.",
      keyTopics: ["Architecture Review", "WebSocket Latency", "Automated Deliverables"],
      decisions: ["Approved architecture benchmarks and automated task generation."],
      actionItems: [
        { id: "ai-1", task: "Review conference transcript and share deliverables", assignee: currentUser ? currentUser.username : "Host", deadline: "Tomorrow", completed: false }
      ],
      sentiment: "Productive"
    };

    try {
      const res = await fetch("/api/gemini/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: meetingTitle,
          transcript: finalTranscript,
          participants: participants
        })
      });
      if (res.ok) {
        const data = await res.json();
        aiResult = {
          summary: data.summary || aiResult.summary,
          keyTopics: data.keyTopics || aiResult.keyTopics,
          decisions: data.decisions || aiResult.decisions,
          actionItems: (data.actionItems || []).map((item: any, idx: number) => ({
            id: "act-" + idx + "-" + Date.now(),
            task: item.task || "Task",
            assignee: item.assignee || "Unassigned",
            deadline: item.deadline || "ASAP",
            completed: false
          })),
          sentiment: data.sentiment || "Productive"
        };
      }
    } catch (err) {
      console.error("Failed to fetch AI summary from backend:", err);
    }

    const newRecord: MeetingRecord = {
      id: "meeting-" + Date.now(),
      title: meetingTitle,
      date: new Date().toLocaleString(),
      duration: formatTime(recordingSeconds),
      participants: participants,
      transcript: finalTranscript,
      summary: aiResult.summary,
      keyTopics: aiResult.keyTopics,
      decisions: aiResult.decisions,
      actionItems: aiResult.actionItems,
      sentiment: aiResult.sentiment
    };

    if (currentUser) {
      try {
        await setDoc(doc(db, "meetings", newRecord.id), {
          ...newRecord,
          ownerId: currentUser.uid,
          createdAtMs: Date.now()
        });
        const analytics = getFirebaseAnalytics();
        if (analytics) {
          logEvent(analytics, "meeting_saved", { duration_seconds: recordingSeconds });
        }
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.CREATE, `meetings/${newRecord.id}`);
        } catch {
          setFirestoreNotice(
            "Meeting saved in session, but Cloud Firestore rejected the write. Check your Firestore security rules."
          );
        }
      }
    }

    setMeetings((prev) => {
      const withoutPreset = prev.filter((m) => m.id !== "preset-1");
      return [newRecord, ...withoutPreset];
    });
    setSelectedMeeting(newRecord);
    setCurrentView("review");
  };

  const handleAddParticipant = (e: React.FormEvent) => {
    e.preventDefault();
    if (newParticipantName.trim() && !participants.includes(newParticipantName.trim())) {
      setParticipants([...participants, newParticipantName.trim()]);
      setNewParticipantName("");
      setShowAddParticipant(false);
    }
  };

  const handleRemoveParticipant = (nameToRemove: string) => {
    if (participants.length <= 1) {
      return;
    }
    setParticipants(participants.filter(p => p !== nameToRemove));
  };

  const handleConnectDevice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeviceCode.trim()) return;
    const newDev: ConnectedDevice = {
      id: "dev-" + Date.now(),
      name: `Device (${newDeviceCode})`,
      type: "mobile",
      status: "connected",
      battery: "94%"
    };
    setConnectedDevices([...connectedDevices, newDev]);
    setParticipants(prev => [...prev, newDev.name]);
    setNewDeviceCode("");
    setShowDeviceModal(false);
  };

  const exportMarkdown = (meeting: MeetingRecord) => {
    const md = `# ${meeting.title}
**Date:** ${meeting.date} | **Duration:** ${meeting.duration} | **Sentiment:** ${meeting.sentiment}
**Participants:** ${meeting.participants.join(", ")}

## Executive Summary
${meeting.summary}

## Key Topics
${meeting.keyTopics.map(t => `- ${t}`).join("\n")}

## Key Decisions
${meeting.decisions.map(d => `- ${d}`).join("\n")}

## Action Items
${meeting.actionItems.map(a => `- [${a.completed ? 'x' : ' '}] ${a.task} (@${a.assignee} - Due: ${a.deadline})`).join("\n")}

## Full Transcript
${meeting.transcript.map(t => `[${t.timestamp}] **${t.speaker}:** ${t.text}`).join("\n\n")}
`;

    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${meeting.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.md`;
    a.click();
  };

  const exportPDF = () => {
    window.print();
  };

  const handleDeleteMeeting = async (id: string) => {
    if (currentUser && id !== "preset-1") {
      try {
        await deleteDoc(doc(db, "meetings", id));
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.DELETE, `meetings/${id}`);
        } catch {
          setFirestoreNotice("Unable to delete from Firestore. Check your Firestore security rules.");
        }
      }
    }
    const updated = meetings.filter(m => m.id !== id);
    setMeetings(updated);
    if (selectedMeeting?.id === id) {
      setSelectedMeeting(null);
      setCurrentView("dashboard");
    }
  };

  const handleAskAI = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qaQuestion.trim() || !selectedMeeting) return;

    setQaLoading(true);
    setQaAnswer("");
    try {
      const res = await fetch("/api/gemini/qa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: qaQuestion,
          transcript: selectedMeeting.transcript,
          summary: selectedMeeting.summary
        })
      });
      const data = await res.json();
      setQaAnswer(data.answer || "No response received.");
    } catch (err) {
      setQaAnswer("Error connecting to Gemini AI assistant.");
    } finally {
      setQaLoading(false);
    }
  };

  const filteredMeetings = meetings.filter(m => {
    const matchesSearch = m.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.summary.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.participants.some(p => p.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesSentiment = filterSentiment === "All" || m.sentiment === filterSentiment;
    return matchesSearch && matchesSentiment;
  });

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 font-sans">
        <div className="flex flex-col items-center space-y-3">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/20 animate-pulse">
            <Zap className="w-6 h-6 fill-white" />
          </div>
          <p className="text-xs text-slate-400">Connecting to Vinxa Live...</p>
        </div>
      </div>
    );
  }

  // IF NOT LOGGED IN, RENDER SECURE LOGIN PORTAL
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 font-sans selection:bg-indigo-500 selection:text-white relative overflow-hidden">
        {/* Background ambient glow */}
        <div className="absolute w-[500px] h-[500px] bg-indigo-600/15 rounded-full blur-3xl pointer-events-none -top-32 -left-32"></div>
        <div className="absolute w-[500px] h-[500px] bg-violet-600/15 rounded-full blur-3xl pointer-events-none -bottom-32 -right-32"></div>

        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-8 space-y-6 relative z-10">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/20 mx-auto">
              <Zap className="w-6 h-6 fill-white" />
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white">Vinxa Live Portal</h1>
            <p className="text-xs text-slate-400">Secure AI Meeting Assistant & Conference Suite</p>
          </div>

          {/* Mode Switcher Tabs */}
          <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button
              onClick={() => { setAuthMode("login"); setAuthError(""); }}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors ${
                authMode === "login" ? "bg-indigo-600 text-white shadow-xs" : "text-slate-400 hover:text-white"
              }`}
            >
              Sign In
            </button>
            <button
              onClick={() => { setAuthMode("signup"); setAuthError(""); }}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors ${
                authMode === "signup" ? "bg-indigo-600 text-white shadow-xs" : "text-slate-400 hover:text-white"
              }`}
            >
              Create Account
            </button>
          </div>

          {authError && (
            <div className="p-3 bg-rose-950/60 border border-rose-900 text-rose-300 rounded-xl text-xs flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{authError}</span>
            </div>
          )}

          {authMode === "login" ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3 w-4 h-4 text-slate-500" />
                  <input
                    type="email"
                    placeholder="e.g., aditya@example.com"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">Secure Password</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 w-4 h-4 text-slate-500" />
                  <input
                    type="password"
                    placeholder="Enter your password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold rounded-xl text-sm shadow-md transition-all shadow-indigo-500/20"
              >
                {authBusy ? "Signing In..." : "Sign In to Account"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSignup} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">Username</label>
                <div className="relative">
                  <User className="absolute left-3.5 top-3 w-4 h-4 text-slate-500" />
                  <input
                    type="text"
                    placeholder="e.g., Aditya Gupta"
                    value={signupUsername}
                    onChange={(e) => setSignupUsername(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3 w-4 h-4 text-slate-500" />
                  <input
                    type="email"
                    placeholder="e.g., aditya@example.com"
                    value={signupEmail}
                    onChange={(e) => setSignupEmail(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">Set Secure Password (Min 6 chars)</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 w-4 h-4 text-slate-500" />
                  <input
                    type="password"
                    placeholder="Create password"
                    value={signupPassword}
                    onChange={(e) => setSignupPassword(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">Confirm Password</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 w-4 h-4 text-slate-500" />
                  <input
                    type="password"
                    placeholder="Confirm password"
                    value={signupConfirm}
                    onChange={(e) => setSignupConfirm(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold rounded-xl text-sm shadow-md transition-all shadow-indigo-500/20"
              >
                {authBusy ? "Creating Account..." : "Create Account & Login"}
              </button>
            </form>
          )}

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-800"></div>
            <span className="shrink mx-3 text-[11px] text-slate-500">or</span>
            <div className="flex-grow border-t border-slate-800"></div>
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={authBusy}
            className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-white font-semibold rounded-xl text-sm border border-slate-700 transition-all flex items-center justify-center space-x-2"
          >
            <Shield className="w-4 h-4 text-indigo-400" />
            <span>Continue with Google</span>
          </button>

          <div className="pt-4 border-t border-slate-800 text-center">
            <p className="text-[11px] text-slate-500">Secured by Firebase Authentication & Cloud Firestore.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen flex flex-col font-sans selection:bg-indigo-500 selection:text-white ${
      darkMode ? "bg-slate-950 text-slate-100" : "bg-slate-50 text-slate-800"
    }`}>
      {/* Top Navbar */}
      <header className={`border-b sticky top-0 z-40 shadow-xs no-print ${
        darkMode ? "bg-slate-900 border-slate-800 text-slate-100" : "bg-white border-slate-200 text-slate-800"
      }`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3 cursor-pointer" onClick={() => setCurrentView("dashboard")}>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/20">
              <Zap className="w-5 h-5 fill-white" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className={`font-bold text-lg tracking-tight ${darkMode ? "text-white" : "text-slate-900"}`}>Vinxa Live</span>
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${
                  darkMode ? "bg-indigo-950/80 text-indigo-300 border-indigo-800" : "bg-indigo-50 text-indigo-700 border-indigo-200"
                }`}>Conference Suite</span>
              </div>
              <p className={`text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>Welcome, {currentUser.username}</p>
            </div>
          </div>

          <nav className="hidden md:flex items-center space-x-1">
            <button
              onClick={() => setCurrentView("dashboard")}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                currentView === "dashboard"
                  ? darkMode ? "bg-indigo-950/80 text-indigo-300 font-semibold border border-indigo-800" : "bg-indigo-50 text-indigo-700 font-semibold"
                  : darkMode ? "text-slate-300 hover:bg-slate-800" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              Dashboard
            </button>
            <button
              onClick={() => setCurrentView("history")}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                currentView === "history"
                  ? darkMode ? "bg-indigo-950/80 text-indigo-300 font-semibold border border-indigo-800" : "bg-indigo-50 text-indigo-700 font-semibold"
                  : darkMode ? "text-slate-300 hover:bg-slate-800" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              Meeting History & Search ({meetings.length})
            </button>
          </nav>

          <div className="flex items-center space-x-3">
            <button
              onClick={() => setShowSettingsModal(true)}
              className={`p-2.5 rounded-xl border transition-colors flex items-center space-x-1.5 text-xs font-semibold ${
                darkMode ? "bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700" : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200"
              }`}
              title="Account Settings"
            >
              <Settings className="w-4 h-4 text-indigo-400" />
              <span className="hidden sm:inline">Settings</span>
            </button>

            <button
              onClick={() => setDarkMode(!darkMode)}
              className={`p-2.5 rounded-xl border transition-colors ${
                darkMode ? "bg-slate-800 border-slate-700 text-amber-400 hover:bg-slate-700" : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200"
              }`}
              title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              onClick={handleLogout}
              className={`p-2.5 rounded-xl border transition-colors text-rose-400 ${
                darkMode ? "bg-slate-800 border-slate-700 hover:bg-slate-700" : "bg-slate-100 border-slate-200 hover:bg-slate-200"
              }`}
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>

            {isRecording ? (
              <button
                onClick={() => setCurrentView("live")}
                className="flex items-center space-x-2 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-sm font-medium shadow-sm transition-all animate-pulse"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-white"></span>
                <span>Live ({formatTime(recordingSeconds)})</span>
              </button>
            ) : (
              <button
                onClick={startLiveMeeting}
                className="flex items-center space-x-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-medium shadow-sm shadow-indigo-500/20 transition-all hover:shadow"
              >
                <VideoIcon className="w-4 h-4" />
                <span>Start Conference</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col">
        {firestoreNotice && (
          <div className="mb-4 p-3 rounded-xl border border-amber-800/70 bg-amber-950/50 text-amber-200 text-xs flex items-center justify-between gap-2 no-print">
            <div className="flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
              <span>{firestoreNotice}</span>
            </div>
            <button
              onClick={() => setFirestoreNotice("")}
              className="text-amber-300 hover:text-white shrink-0"
              aria-label="Dismiss notice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* 1. DASHBOARD VIEW */}
        {currentView === "dashboard" && (
          <div className="space-y-8 animate-fadeIn">
            {/* Hero Banner */}
            <div className="bg-gradient-to-r from-indigo-900 via-indigo-800 to-violet-900 rounded-2xl p-8 text-white shadow-xl relative overflow-hidden">
              <div className="absolute right-0 top-0 w-96 h-96 bg-indigo-600/20 rounded-full blur-3xl pointer-events-none"></div>
              <div className="relative z-10 max-w-2xl space-y-4">
                <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-indigo-800/80 border border-indigo-700 text-indigo-200 text-xs font-medium">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-300" />
                  <span>Secure Account • In-Meeting Tab Sharing • Side-by-Side AI</span>
                </div>
                <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
                  Welcome back, {currentUser.username}!
                </h1>
                <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
                  Manage your secure account credentials, launch professional video conference meetings, share browser tabs live, and review Gemini AI summaries instantly.
                </p>
                <div className="flex flex-wrap gap-3 pt-2">
                  <button
                    onClick={startLiveMeeting}
                    className="px-6 py-3 bg-white text-indigo-900 font-semibold rounded-xl shadow-lg hover:bg-indigo-50 transition-all flex items-center space-x-2"
                  >
                    <VideoIcon className="w-5 h-5 text-indigo-600" />
                    <span>Start Live Conference Room</span>
                  </button>
                  <button
                    onClick={() => setShowSettingsModal(true)}
                    className="px-6 py-3 bg-indigo-700/80 hover:bg-indigo-700 text-white font-semibold rounded-xl border border-indigo-600 transition-all flex items-center space-x-2"
                  >
                    <Settings className="w-5 h-5 text-indigo-200" />
                    <span>Manage Account Credentials</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Quick Stats Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className={`p-5 rounded-xl border shadow-xs flex items-center space-x-4 ${
                darkMode ? "bg-slate-900 border-slate-800 text-slate-100" : "bg-white border-slate-200 text-slate-800"
              }`}>
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${darkMode ? "bg-indigo-950 text-indigo-400" : "bg-indigo-50 text-indigo-600"}`}>
                  <VideoIcon className="w-6 h-6" />
                </div>
                <div>
                  <p className={`text-sm font-medium ${darkMode ? "text-slate-400" : "text-slate-500"}`}>Total Meetings</p>
                  <p className={`text-2xl font-bold ${darkMode ? "text-white" : "text-slate-900"}`}>{meetings.length}</p>
                </div>
              </div>
              <div className={`p-5 rounded-xl border shadow-xs flex items-center space-x-4 ${
                darkMode ? "bg-slate-900 border-slate-800 text-slate-100" : "bg-white border-slate-200 text-slate-800"
              }`}>
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${darkMode ? "bg-emerald-950 text-emerald-400" : "bg-emerald-50 text-emerald-600"}`}>
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <p className={`text-sm font-medium ${darkMode ? "text-slate-400" : "text-slate-500"}`}>Action Items Tracked</p>
                  <p className={`text-2xl font-bold ${darkMode ? "text-white" : "text-slate-900"}`}>
                    {meetings.reduce((acc, m) => acc + m.actionItems.length, 0)}
                  </p>
                </div>
              </div>
              <div className={`p-5 rounded-xl border shadow-xs flex items-center space-x-4 ${
                darkMode ? "bg-slate-900 border-slate-800 text-slate-100" : "bg-white border-slate-200 text-slate-800"
              }`}>
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${darkMode ? "bg-violet-950 text-violet-400" : "bg-violet-50 text-violet-600"}`}>
                  <Sparkles className="w-6 h-6" />
                </div>
                <div>
                  <p className={`text-sm font-medium ${darkMode ? "text-slate-400" : "text-slate-500"}`}>AI Insights Generated</p>
                  <p className={`text-2xl font-bold ${darkMode ? "text-white" : "text-slate-900"}`}>{meetings.length}</p>
                </div>
              </div>
              <div className={`p-5 rounded-xl border shadow-xs flex items-center space-x-4 ${
                darkMode ? "bg-slate-900 border-slate-800 text-slate-100" : "bg-white border-slate-200 text-slate-800"
              }`}>
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${darkMode ? "bg-amber-950 text-amber-400" : "bg-amber-50 text-amber-600"}`}>
                  <Shield className="w-6 h-6" />
                </div>
                <div>
                  <p className={`text-sm font-medium ${darkMode ? "text-slate-400" : "text-slate-500"}`}>Account Security</p>
                  <p className={`text-2xl font-bold ${darkMode ? "text-white" : "text-slate-900"}`}>Verified</p>
                </div>
              </div>
            </div>

            {/* Recent Meetings */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className={`text-xl font-bold ${darkMode ? "text-white" : "text-slate-900"}`}>Recent Meetings & Transcripts</h2>
                  <p className={`text-sm ${darkMode ? "text-slate-400" : "text-slate-500"}`}>Select any meeting to view summaries, full transcripts, and action items.</p>
                </div>
                <button
                  onClick={() => setCurrentView("history")}
                  className="text-sm font-semibold text-indigo-400 hover:text-indigo-300 flex items-center space-x-1"
                >
                  <span>View All History</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {meetings.slice(0, 4).map((meeting) => (
                  <div
                    key={meeting.id}
                    onClick={() => {
                      setSelectedMeeting(meeting);
                      setCurrentView("review");
                    }}
                    className={`p-6 rounded-xl border shadow-xs transition-all cursor-pointer flex flex-col justify-between space-y-4 group ${
                      darkMode ? "bg-slate-900 border-slate-800 hover:border-indigo-500/50" : "bg-white border-slate-200 hover:shadow-md"
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                          darkMode ? "bg-slate-800 text-slate-300" : "bg-slate-100 text-slate-700"
                        }`}>
                          {meeting.sentiment}
                        </span>
                        <div className={`flex items-center space-x-1.5 text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                          <Clock className="w-3.5 h-3.5" />
                          <span>{meeting.duration}</span>
                        </div>
                      </div>
                      <h3 className={`font-bold transition-colors line-clamp-1 ${
                        darkMode ? "text-white group-hover:text-indigo-400" : "text-slate-900 group-hover:text-indigo-600"
                      }`}>
                        {meeting.title}
                      </h3>
                      <p className={`text-xs flex items-center space-x-1 ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{meeting.date}</span>
                      </p>
                      <p className={`text-xs line-clamp-2 pt-1 ${darkMode ? "text-slate-300" : "text-slate-600"}`}>
                        {meeting.summary}
                      </p>
                    </div>

                    <div className={`pt-3 border-t flex items-center justify-between text-xs ${
                      darkMode ? "border-slate-800 text-slate-400" : "border-slate-100 text-slate-500"
                    }`}>
                      <div className="flex items-center space-x-1">
                        <Users className="w-3.5 h-3.5" />
                        <span>{meeting.participants.length} participants</span>
                      </div>
                      <span className="font-semibold text-indigo-400 group-hover:translate-x-1 transition-transform inline-flex items-center space-x-1">
                        <span>View Notes</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 2. LIVE MEETING CONFERENCE SUITE */}
        {currentView === "live" && (
          <div className="flex-1 flex flex-col space-y-4 animate-fadeIn">
            <div className={`p-4 rounded-xl border shadow-xs flex flex-wrap items-center justify-between gap-4 ${
              darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
            }`}>
              <div className="flex items-center space-x-3">
                <div className="flex items-center space-x-2">
                  <span className="relative flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-500"></span>
                  </span>
                  <span className={`font-bold text-sm sm:text-base ${darkMode ? "text-white" : "text-slate-900"}`}>
                    Conference Room Live
                  </span>
                </div>
                <div className={`h-4 w-px ${darkMode ? "bg-slate-700" : "bg-slate-300"}`}></div>
                <input
                  type="text"
                  value={meetingTitle}
                  onChange={(e) => setMeetingTitle(e.target.value)}
                  className={`font-medium border rounded-lg px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 w-64 sm:w-80 ${
                    darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-slate-50 border-slate-200 text-slate-800"
                  }`}
                />
              </div>

              <div className="flex items-center space-x-3">
                <div className={`px-3 py-1.5 rounded-lg border text-xs font-mono font-semibold flex items-center space-x-1.5 ${
                  darkMode ? "bg-indigo-950/60 border-indigo-800 text-indigo-300" : "bg-indigo-50 border-indigo-100 text-indigo-700"
                }`}>
                  <Clock className="w-3.5 h-3.5" />
                  <span>{formatTime(recordingSeconds)}</span>
                </div>

                <button
                  onClick={() => setShowDeviceModal(true)}
                  className="flex items-center space-x-1.5 px-3 py-1.5 bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-400 border border-indigo-500/30 rounded-lg text-xs font-semibold transition-colors"
                >
                  <Wifi className="w-3.5 h-3.5" />
                  <span>Devices ({connectedDevices.length})</span>
                </button>
              </div>
            </div>

            {/* Immersive Main Conference Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1">
              
              {/* Left Stage */}
              <div className="lg:col-span-7 flex flex-col space-y-4">
                <div className={`rounded-2xl border shadow-lg flex flex-col overflow-hidden flex-1 min-h-[420px] relative ${
                  darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
                }`}>
                  <div className={`p-3.5 border-b flex items-center justify-between z-10 ${
                    darkMode ? "bg-slate-900/90 border-slate-800" : "bg-slate-50/90 border-slate-100"
                  }`}>
                    <div className="flex items-center space-x-2">
                      <Cast className="w-4 h-4 text-indigo-400" />
                      <h3 className={`font-bold text-xs ${darkMode ? "text-white" : "text-slate-900"}`}>
                        {isSharingTab ? "Shared Tab Live Display" : "Active Speaker & Participant Gallery"}
                      </h3>
                    </div>
                    {isSharingTab && (
                      <button
                        onClick={stopTabSharing}
                        className="flex items-center space-x-1 px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-all animate-pulse"
                      >
                        <StopCircle className="w-3.5 h-3.5" />
                        <span>Stop Tab Share</span>
                      </button>
                    )}
                  </div>

                  <div className="flex-1 bg-slate-950 flex items-center justify-center relative overflow-hidden">
                    {isSharingTab ? (
                      <video
                        ref={sharedVideoRef}
                        autoPlay
                        playsInline
                        muted
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <div className="grid grid-cols-2 gap-3 p-4 w-full h-full items-center">
                        {connectedDevices.map((dev) => (
                          <div key={dev.id} className="relative rounded-xl bg-slate-900 border border-slate-800 overflow-hidden flex flex-col items-center justify-center p-6 h-44 shadow-lg group">
                            <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-indigo-600 to-violet-600 flex items-center justify-center text-white font-bold text-xl shadow-md mb-2">
                              {dev.name.charAt(0)}
                            </div>
                            <span className="text-xs font-bold text-white tracking-wide">{dev.name}</span>
                            <span className="text-[10px] text-emerald-400 mt-0.5 flex items-center space-x-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                              <span>{dev.type} • Active</span>
                            </span>

                            <div className="absolute bottom-3 left-3 flex items-center space-x-1 bg-slate-950/80 px-2 py-1 rounded-md border border-slate-800 text-[10px] text-slate-300">
                              <Volume2 className="w-3 h-3 text-indigo-400 animate-pulse" />
                              <span>Audio Active</span>
                            </div>

                            <div className="absolute top-3 right-3 text-[10px] text-slate-400 bg-slate-950/80 px-2 py-0.5 rounded border border-slate-800">
                              {dev.battery}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Column: Side-by-Side Live Transcript & AI */}
              <div className="lg:col-span-5 flex flex-col space-y-4">
                <div className={`flex rounded-xl p-1 border ${
                  darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
                }`}>
                  <button
                    onClick={() => setActiveTabPanel("transcript")}
                    className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center space-x-1.5 ${
                      activeTabPanel === "transcript"
                        ? "bg-indigo-600 text-white shadow-xs"
                        : darkMode ? "text-slate-400 hover:text-white" : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Live Transcript</span>
                  </button>
                  <button
                    onClick={() => setActiveTabPanel("ai")}
                    className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center space-x-1.5 ${
                      activeTabPanel === "ai"
                        ? "bg-indigo-600 text-white shadow-xs"
                        : darkMode ? "text-slate-400 hover:text-white" : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>AI Insights</span>
                  </button>
                  <button
                    onClick={() => setActiveTabPanel("participants")}
                    className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center space-x-1.5 ${
                      activeTabPanel === "participants"
                        ? "bg-indigo-600 text-white shadow-xs"
                        : darkMode ? "text-slate-400 hover:text-white" : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>People ({participants.length})</span>
                  </button>
                </div>

                <div className={`rounded-xl border shadow-xs flex flex-col flex-1 h-[420px] overflow-hidden ${
                  darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
                }`}>
                  {activeTabPanel === "transcript" && (
                    <div className="flex-1 p-4 overflow-y-auto space-y-3">
                      <div className="flex items-center justify-between border-b pb-2 mb-2 border-slate-800 text-xs text-slate-400">
                        <span>Side-by-Side Real-Time Speech Stream</span>
                        <span>{transcript.length} utterances</span>
                      </div>
                      {transcript.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 space-y-2">
                          <Mic className="w-8 h-8 animate-pulse text-indigo-400" />
                          <p className="text-sm font-medium">Listening for speech...</p>
                        </div>
                      ) : (
                        transcript.map((item) => (
                          <div
                            key={item.id}
                            className={`p-3 rounded-xl space-y-1 border text-xs ${
                              item.isAiNote
                                ? darkMode ? "bg-amber-950/40 border-amber-900/60 text-amber-200" : "bg-amber-50 border-amber-200 text-amber-900"
                                : darkMode ? "bg-slate-800/60 border-slate-800 text-slate-200" : "bg-slate-50 border-slate-100 text-slate-800"
                            }`}
                          >
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-bold text-indigo-400">{item.speaker}</span>
                              <span className="text-slate-500 font-mono text-[10px]">{item.timestamp}</span>
                            </div>
                            <p className="leading-relaxed">{item.text}</p>
                          </div>
                        ))
                      )}
                      <div ref={transcriptEndRef} />
                    </div>
                  )}

                  {activeTabPanel === "ai" && (
                    <div className="flex-1 p-4 overflow-y-auto space-y-4">
                      <div>
                        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Live Executive Summary</p>
                        <p className={`text-xs p-3 rounded-lg border leading-relaxed ${
                          darkMode ? "bg-indigo-950/40 border-indigo-900 text-indigo-200" : "bg-indigo-50/60 border-indigo-100 text-slate-700"
                        }`}>
                          {aiSummaryPreview}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Live Action Items</p>
                        <ul className="space-y-2">
                          {liveActionItems.map((act, idx) => (
                            <li key={idx} className={`text-xs flex items-start space-x-2 p-2.5 rounded-lg border ${
                              darkMode ? "bg-slate-800/60 border-slate-800 text-slate-300" : "bg-slate-50 border-slate-100 text-slate-700"
                            }`}>
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                              <span>{act}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}

                  {activeTabPanel === "participants" && (
                    <div className="flex-1 p-4 overflow-y-auto space-y-3">
                      <div className="flex items-center justify-between border-b pb-2 border-slate-800">
                        <span className="text-xs font-semibold text-slate-400">Meeting Participants</span>
                        <button
                          onClick={() => setShowAddParticipant(!showAddParticipant)}
                          className="text-indigo-400 text-xs font-semibold flex items-center space-x-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add</span>
                        </button>
                      </div>

                      {showAddParticipant && (
                        <form onSubmit={handleAddParticipant} className={`space-y-2 p-3 rounded-lg border ${
                          darkMode ? "bg-slate-800 border-slate-700" : "bg-slate-50 border-slate-200"
                        }`}>
                          <input
                            type="text"
                            placeholder="Participant name..."
                            value={newParticipantName}
                            onChange={(e) => setNewParticipantName(e.target.value)}
                            className={`w-full text-xs px-2.5 py-1.5 border rounded-md focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                              darkMode ? "bg-slate-900 border-slate-700 text-white" : "bg-white border-slate-200 text-slate-900"
                            }`}
                            autoFocus
                          />
                          <div className="flex justify-end space-x-2">
                            <button
                              type="button"
                              onClick={() => setShowAddParticipant(false)}
                              className="px-2 py-1 text-xs text-slate-400"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="px-3 py-1 bg-indigo-600 text-white rounded-md text-xs font-medium hover:bg-indigo-700"
                            >
                              Add
                            </button>
                          </div>
                        </form>
                      )}

                      <div className="space-y-2">
                        {participants.map((p, idx) => (
                          <div key={idx} className={`flex items-center justify-between p-2.5 rounded-lg border text-xs ${
                            darkMode ? "bg-slate-800/60 border-slate-800 text-white" : "bg-slate-50 border-slate-100 text-slate-800"
                          }`}>
                            <div className="flex items-center space-x-2.5">
                              <div className="w-7 h-7 rounded-full bg-indigo-950 text-indigo-300 font-bold text-xs flex items-center justify-center">
                                {p.charAt(0)}
                              </div>
                              <span className="font-semibold">{p}</span>
                            </div>
                            <button
                              onClick={() => handleRemoveParticipant(p)}
                              className="text-slate-400 hover:text-rose-400"
                              title="Remove"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

            </div>

            {/* Bottom Conference Control Bar */}
            <div className={`p-4 rounded-2xl border shadow-xl flex flex-wrap items-center justify-between gap-4 ${
              darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
            }`}>
              <div className="flex items-center space-x-3">
                <button
                  onClick={() => setIsMicMuted(!isMicMuted)}
                  className={`p-3 rounded-xl border text-sm font-medium transition-colors flex items-center space-x-2 ${
                    isMicMuted
                      ? "bg-rose-600 border-rose-700 text-white"
                      : darkMode ? "bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700" : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {isMicMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  <span className="hidden sm:inline">{isMicMuted ? "Unmute" : "Mute"}</span>
                </button>

                <button
                  onClick={() => setIsVideoOff(!isVideoOff)}
                  className={`p-3 rounded-xl border text-sm font-medium transition-colors flex items-center space-x-2 ${
                    isVideoOff
                      ? "bg-rose-600 border-rose-700 text-white"
                      : darkMode ? "bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700" : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {isVideoOff ? <VideoOff className="w-4 h-4" /> : <VideoIcon className="w-4 h-4" />}
                  <span className="hidden sm:inline">{isVideoOff ? "Start Video" : "Stop Video"}</span>
                </button>
              </div>

              <div className="flex items-center space-x-3">
                {isSharingTab ? (
                  <button
                    onClick={stopTabSharing}
                    className="px-5 py-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-sm font-semibold shadow-md flex items-center space-x-2 transition-all animate-pulse"
                  >
                    <StopCircle className="w-4 h-4" />
                    <span>Stop Tab Share</span>
                  </button>
                ) : (
                  <button
                    onClick={startTabSharing}
                    className="px-5 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold shadow-md flex items-center space-x-2 transition-all hover:scale-105"
                  >
                    <Monitor className="w-4 h-4" />
                    <span>Share Tab Live</span>
                  </button>
                )}

                <button
                  onClick={() => setShowDeviceModal(true)}
                  className={`px-4 py-3 border rounded-xl text-sm font-medium transition-colors flex items-center space-x-2 ${
                    darkMode ? "bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700" : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <Wifi className="w-4 h-4 text-indigo-400" />
                  <span className="hidden sm:inline">Connect Devices</span>
                </button>
              </div>

              <div>
                <button
                  onClick={stopRecording}
                  className="px-6 py-3 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-xl shadow-lg transition-all flex items-center space-x-2"
                >
                  <Square className="w-4 h-4 fill-white" />
                  <span>Leave & Summarize</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 3. POST-MEETING REVIEW & SUMMARY VIEW */}
        {currentView === "review" && selectedMeeting && (
          <div className="space-y-6 animate-fadeIn print-container">
            <div className={`p-4 rounded-xl border shadow-xs flex flex-wrap items-center justify-between gap-4 no-print ${
              darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
            }`}>
              <button
                onClick={() => setCurrentView("dashboard")}
                className="flex items-center space-x-2 text-sm font-semibold text-indigo-400 hover:text-indigo-300"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Dashboard</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => {
                    setShowShareModal(true);
                    setShareLinkCopied(false);
                  }}
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium flex items-center space-x-1.5 transition-colors ${
                    darkMode ? "bg-indigo-950/80 text-indigo-300 border border-indigo-800 hover:bg-indigo-900" : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                  }`}
                >
                  <Share2 className="w-4 h-4" />
                  <span>Share Read-Only Link</span>
                </button>
                <button
                  onClick={() => exportMarkdown(selectedMeeting)}
                  className={`px-3.5 py-2 border rounded-lg text-sm font-medium flex items-center space-x-1.5 transition-colors ${
                    darkMode ? "bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700" : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <Download className="w-4 h-4" />
                  <span>Export MD</span>
                </button>
                <button
                  onClick={exportPDF}
                  className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-medium flex items-center space-x-1.5 transition-colors shadow-xs"
                >
                  <FileText className="w-4 h-4" />
                  <span>Export Meeting PDF</span>
                </button>
                <button
                  onClick={() => handleDeleteMeeting(selectedMeeting.id)}
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium flex items-center space-x-1.5 transition-colors ${
                    darkMode ? "bg-rose-950/60 text-rose-300 border border-rose-900 hover:bg-rose-900" : "bg-rose-50 text-rose-700 hover:bg-rose-100"
                  }`}
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete</span>
                </button>
              </div>
            </div>

            {/* Meeting Header */}
            <div className={`p-6 sm:p-8 rounded-2xl border shadow-xs space-y-4 ${
              darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
            }`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`text-xs font-semibold px-3 py-1 rounded-full border ${
                  darkMode ? "bg-slate-800 text-slate-300 border-slate-700" : "bg-indigo-50 text-indigo-700 border-indigo-200"
                }`}>
                  {selectedMeeting.sentiment} Sentiment
                </span>
                <div className={`flex items-center space-x-4 text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                  <span className="flex items-center space-x-1"><Calendar className="w-3.5 h-3.5" /> <span>{selectedMeeting.date}</span></span>
                  <span className="flex items-center space-x-1"><Clock className="w-3.5 h-3.5" /> <span>{selectedMeeting.duration}</span></span>
                </div>
              </div>

              <h1 className={`text-2xl sm:text-3xl font-extrabold ${darkMode ? "text-white" : "text-slate-900"}`}>{selectedMeeting.title}</h1>
              
              <div className={`flex items-center space-x-2 text-xs ${darkMode ? "text-slate-300" : "text-slate-600"}`}>
                <Users className="w-4 h-4 text-indigo-400" />
                <span className="font-semibold">Participants:</span>
                <span>{selectedMeeting.participants.join(", ")}</span>
              </div>
            </div>

            {/* Executive Summary */}
            <div className={`p-6 rounded-2xl border space-y-3 shadow-xs ${
              darkMode ? "bg-indigo-950/30 border-indigo-900 text-indigo-100" : "bg-gradient-to-br from-indigo-50/80 to-violet-50/80 border-indigo-100"
            }`}>
              <div className="flex items-center space-x-2">
                <Sparkles className="w-5 h-5 text-indigo-400" />
                <h2 className="font-bold text-base">Executive AI Summary</h2>
              </div>
              <p className={`text-sm leading-relaxed ${darkMode ? "text-indigo-200" : "text-slate-700"}`}>
                {selectedMeeting.summary}
              </p>
            </div>

            {/* Decisions & Action Items */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className={`p-6 rounded-2xl border shadow-xs space-y-4 ${
                darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
              }`}>
                <div className={`flex items-center space-x-2 border-b pb-3 ${darkMode ? "border-slate-800 text-white" : "border-slate-100 text-slate-900"}`}>
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  <h3 className="font-bold text-base">Key Decisions Made</h3>
                </div>
                <ul className="space-y-2.5">
                  {selectedMeeting.decisions.map((dec, idx) => (
                    <li key={idx} className={`flex items-start space-x-2.5 text-sm p-3 rounded-xl border ${
                      darkMode ? "bg-slate-800/60 border-slate-800 text-slate-200" : "bg-slate-50 border-slate-100 text-slate-700"
                    }`}>
                      <span className={`w-6 h-6 rounded-full font-bold text-xs flex items-center justify-center shrink-0 mt-0.5 ${
                        darkMode ? "bg-emerald-950 text-emerald-300" : "bg-emerald-100 text-emerald-700"
                      }`}>
                        {idx + 1}
                      </span>
                      <span>{dec}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className={`p-6 rounded-2xl border shadow-xs space-y-4 ${
                darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
              }`}>
                <div className={`flex items-center space-x-2 border-b pb-3 ${darkMode ? "border-slate-800 text-white" : "border-slate-100 text-slate-900"}`}>
                  <Zap className="w-5 h-5 text-indigo-400" />
                  <h3 className="font-bold text-base">Action Items & Task Owners</h3>
                </div>
                <ul className="space-y-2.5">
                  {selectedMeeting.actionItems.map((act) => (
                    <li key={act.id} className={`flex items-start justify-between p-3 rounded-xl border text-sm ${
                      darkMode ? "bg-slate-800/60 border-slate-800 text-slate-200" : "bg-slate-50 border-slate-100 text-slate-700"
                    }`}>
                      <div className="flex items-start space-x-2.5">
                        <input
                          type="checkbox"
                          checked={act.completed}
                          onChange={async () => {
                            const updatedItems = selectedMeeting.actionItems.map(item =>
                              item.id === act.id ? { ...item, completed: !item.completed } : item
                            );
                            const updatedMeeting = { ...selectedMeeting, actionItems: updatedItems };
                            setSelectedMeeting(updatedMeeting);
                            setMeetings(meetings.map(m => m.id === updatedMeeting.id ? updatedMeeting : m));
                            if (currentUser && updatedMeeting.id !== "preset-1") {
                              try {
                                await updateDoc(doc(db, "meetings", updatedMeeting.id), {
                                  actionItems: updatedItems
                                });
                              } catch (err) {
                                try {
                                  handleFirestoreError(err, OperationType.UPDATE, `meetings/${updatedMeeting.id}`);
                                } catch {
                                  // Handled gracefully
                                }
                              }
                            }
                          }}
                          className="mt-1 h-4 w-4 text-indigo-600 rounded border-slate-700 focus:ring-indigo-500 no-print"
                        />
                        <div>
                          <p className={`font-medium ${act.completed ? 'line-through text-slate-500' : darkMode ? 'text-white' : 'text-slate-800'}`}>
                            {act.task}
                          </p>
                          <p className="text-xs text-indigo-400 font-medium mt-0.5">
                            @{act.assignee} • Due: {act.deadline}
                          </p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* AI Q&A */}
            <div className={`p-6 rounded-2xl border shadow-xs space-y-4 no-print ${
              darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
            }`}>
              <div className={`flex items-center space-x-2 border-b pb-3 ${darkMode ? "border-slate-800 text-white" : "border-slate-100 text-slate-900"}`}>
                <MessageSquare className="w-5 h-5 text-indigo-400" />
                <h3 className="font-bold text-base">Ask AI about this Meeting</h3>
              </div>
              <form onSubmit={handleAskAI} className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g., What did Priya say about WebSocket latency?"
                  value={qaQuestion}
                  onChange={(e) => setQaQuestion(e.target.value)}
                  className={`flex-1 text-sm px-4 py-2.5 border rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                    darkMode ? "bg-slate-800 border-slate-700 text-white placeholder-slate-500" : "bg-white border-slate-200 text-slate-900"
                  }`}
                />
                <button
                  type="submit"
                  disabled={qaLoading}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold flex items-center space-x-2 shadow-xs"
                >
                  {qaLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>Ask AI</span>
                </button>
              </form>
              {qaAnswer && (
                <div className={`p-4 rounded-xl border text-sm space-y-1 ${
                  darkMode ? "bg-indigo-950/50 border-indigo-900 text-indigo-200" : "bg-indigo-50/60 border-indigo-100 text-slate-800"
                }`}>
                  <p className="font-semibold text-indigo-400 text-xs">Vinxa AI Assistant Answer:</p>
                  <p className="leading-relaxed">{qaAnswer}</p>
                </div>
              )}
            </div>

            {/* Full Transcript */}
            <div className={`p-6 rounded-2xl border shadow-xs space-y-4 ${
              darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
            }`}>
              <div className={`flex items-center justify-between border-b pb-3 ${darkMode ? "border-slate-800 text-white" : "border-slate-100 text-slate-900"}`}>
                <div className="flex items-center space-x-2">
                  <FileText className="w-5 h-5 text-indigo-400" />
                  <h3 className="font-bold text-base">Full Transcript & Speaker Identification</h3>
                </div>
                <span className={`text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>{selectedMeeting.transcript.length} utterances</span>
              </div>

              <div className="space-y-3 max-h-96 overflow-y-auto pr-2">
                {selectedMeeting.transcript.map((t) => (
                  <div key={t.id} className={`p-3.5 rounded-xl border space-y-1 ${
                    darkMode ? "bg-slate-800/60 border-slate-800 text-slate-200" : "bg-slate-50 border-slate-100 text-slate-800"
                  }`}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-indigo-400">{t.speaker}</span>
                      <span className="text-slate-500 font-mono text-[10px]">{t.timestamp}</span>
                    </div>
                    <p className={`text-sm leading-relaxed ${darkMode ? "text-slate-200" : "text-slate-800"}`}>{t.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 4. HISTORY VIEW */}
        {currentView === "history" && (
          <div className="space-y-6 animate-fadeIn">
            <div className={`p-6 rounded-2xl border shadow-xs flex flex-wrap items-center justify-between gap-4 ${
              darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
            }`}>
              <div>
                <h1 className={`text-2xl font-extrabold ${darkMode ? "text-white" : "text-slate-900"}`}>Meeting History & Archive</h1>
                <p className={`text-sm ${darkMode ? "text-slate-400" : "text-slate-500"}`}>Search past meetings using keywords, open previous transcripts, and review AI summaries.</p>
              </div>
              <button
                onClick={startLiveMeeting}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold shadow-sm flex items-center space-x-2"
              >
                <VideoIcon className="w-4 h-4" />
                <span>New Conference Room</span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search meetings by title, participant, or keyword..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className={`w-full pl-10 pr-4 py-2.5 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-xs ${
                    darkMode ? "bg-slate-900 border-slate-800 text-white placeholder-slate-500" : "bg-white border-slate-200 text-slate-900"
                  }`}
                />
              </div>
              <select
                value={filterSentiment}
                onChange={(e) => setFilterSentiment(e.target.value)}
                className={`px-4 py-2.5 border rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-xs ${
                  darkMode ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200 text-slate-900"
                }`}
              >
                <option value="All">All Sentiments</option>
                <option value="Productive">Productive</option>
                <option value="Strategic">Strategic</option>
                <option value="Technical">Technical</option>
                <option value="Casual">Casual</option>
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredMeetings.length === 0 ? (
                <div className={`col-span-2 p-12 rounded-2xl border text-center space-y-3 ${
                  darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
                }`}>
                  <FileText className="w-12 h-12 text-slate-500 mx-auto" />
                  <p className={`font-semibold text-base ${darkMode ? "text-white" : "text-slate-700"}`}>No meetings found matching your search.</p>
                </div>
              ) : (
                filteredMeetings.map((meeting) => (
                  <div
                    key={meeting.id}
                    className={`p-6 rounded-2xl border shadow-xs hover:shadow-md transition-all flex flex-col justify-between space-y-4 group ${
                      darkMode ? "bg-slate-900 border-slate-800 hover:border-indigo-500/50" : "bg-white border-slate-200"
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                          darkMode ? "bg-slate-800 text-slate-300" : "bg-slate-100 text-slate-700"
                        }`}>
                          {meeting.sentiment}
                        </span>
                        <div className={`flex items-center space-x-1.5 text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                          <Clock className="w-3.5 h-3.5" />
                          <span>{meeting.duration}</span>
                        </div>
                      </div>
                      <h3
                        onClick={() => {
                          setSelectedMeeting(meeting);
                          setCurrentView("review");
                        }}
                        className={`font-bold transition-colors cursor-pointer text-lg ${
                          darkMode ? "text-white group-hover:text-indigo-400" : "text-slate-900 group-hover:text-indigo-600"
                        }`}
                      >
                        {meeting.title}
                      </h3>
                      <p className={`text-xs flex items-center space-x-1 ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{meeting.date}</span>
                      </p>
                      <p className={`text-xs line-clamp-2 ${darkMode ? "text-slate-300" : "text-slate-600"}`}>
                        {meeting.summary}
                      </p>
                    </div>

                    <div className={`pt-3 border-t flex items-center justify-between ${
                      darkMode ? "border-slate-800" : "border-slate-100"
                    }`}>
                      <div className={`flex items-center space-x-1 text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                        <Users className="w-3.5 h-3.5" />
                        <span>{meeting.participants.length} participants</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => {
                            setSelectedMeeting(meeting);
                            setCurrentView("review");
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                            darkMode ? "bg-indigo-950/80 text-indigo-300 border border-indigo-800 hover:bg-indigo-900" : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                          }`}
                        >
                          View Transcript
                        </button>
                        <button
                          onClick={() => handleDeleteMeeting(meeting.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-400 transition-colors"
                          title="Delete meeting"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

      </main>

      {/* Footer */}
      <footer className={`py-6 mt-12 text-center text-xs no-print border-t ${
        darkMode ? "bg-slate-900 border-slate-800 text-slate-400" : "bg-white border-slate-200 text-slate-500"
      }`}>
        <p>Vinxa Live • AI Meeting Intelligence & Live Transcription Assistant for Hackathons</p>
      </footer>

      {/* ACCOUNT SETTINGS & CREDENTIAL UPDATE MODAL */}
      {showSettingsModal && currentUser && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className={`rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 border ${
            darkMode ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200 text-slate-900"
          }`}>
            <div className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto ${
              darkMode ? "bg-indigo-950 text-indigo-400" : "bg-indigo-50 text-indigo-600"
            }`}>
              <Key className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="font-bold text-lg">Account & Credential Settings</h3>
              <p className={`text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                Update your username or secure password.
              </p>
            </div>

            {settingsError && (
              <div className="p-3 bg-rose-950/60 border border-rose-900 text-rose-300 rounded-xl text-xs flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{settingsError}</span>
              </div>
            )}
            {settingsSuccess && (
              <div className="p-3 bg-emerald-950/60 border border-emerald-900 text-emerald-300 rounded-xl text-xs flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>{settingsSuccess}</span>
              </div>
            )}

            <form onSubmit={handleUpdateAccount} className="space-y-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium">Username</label>
                <input
                  type="text"
                  value={updateUsername}
                  onChange={(e) => setUpdateUsername(e.target.value)}
                  className={`w-full text-xs px-3 py-2 border rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                    darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200 text-slate-900"
                  }`}
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium">Email Address</label>
                <input
                  type="email"
                  readOnly
                  value={currentUser.email}
                  className={`w-full text-xs px-3 py-2 border rounded-xl opacity-75 cursor-not-allowed ${
                    darkMode ? "bg-slate-800 border-slate-700 text-slate-300" : "bg-slate-100 border-slate-200 text-slate-600"
                  }`}
                />
              </div>

              <div className="space-y-1 pt-2 border-t border-slate-800">
                <label className="block text-xs font-medium text-amber-400">Current Password (Required for Updates)</label>
                <input
                  type="password"
                  placeholder="Enter current password"
                  value={currentPasswordInput}
                  onChange={(e) => setCurrentPasswordInput(e.target.value)}
                  className={`w-full text-xs px-3 py-2 border rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                    darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200 text-slate-900"
                  }`}
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium">New Password (Optional)</label>
                <input
                  type="password"
                  placeholder="Leave blank to keep current"
                  value={newPasswordInput}
                  onChange={(e) => setNewPasswordInput(e.target.value)}
                  className={`w-full text-xs px-3 py-2 border rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                    darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200 text-slate-900"
                  }`}
                />
              </div>

              <div className="flex space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(false)}
                  className={`flex-1 px-4 py-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                    darkMode ? "bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700" : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all"
                >
                  Update Credentials
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONNECT DEVICES MODAL */}
      {showDeviceModal && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className={`rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 border ${
            darkMode ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200 text-slate-900"
          }`}>
            <div className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto ${
              darkMode ? "bg-indigo-950 text-indigo-400" : "bg-indigo-50 text-indigo-600"
            }`}>
              <Wifi className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="font-bold text-lg">Connect Other Devices Live</h3>
              <p className={`text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                Pair a mobile phone, tablet, or remote laptop to stream audio and video into this meeting.
              </p>
            </div>
            <div className="space-y-3">
              <div>
                <label className={`block text-xs font-medium mb-1 ${darkMode ? "text-slate-300" : "text-slate-700"}`}>Device Name / Peer ID</label>
                <form onSubmit={handleConnectDevice} className="flex gap-2">
                  <input
                    type="text"
                    placeholder="e.g., Sarah's iPad"
                    value={newDeviceCode}
                    onChange={(e) => setNewDeviceCode(e.target.value)}
                    className={`flex-1 text-xs px-3 py-2 border rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                      darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200 text-slate-900"
                    }`}
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shrink-0"
                  >
                    Pair Device
                  </button>
                </form>
              </div>

              <div className={`p-3 rounded-xl border text-xs space-y-2 ${
                darkMode ? "bg-slate-800/60 border-slate-700 text-slate-300" : "bg-slate-50 border-slate-200 text-slate-600"
              }`}>
                <p className="font-semibold">Quick Room Pairing Link:</p>
                <div className="flex items-center space-x-2">
                  <input
                    type="text"
                    readOnly
                    value={`${window.location.origin}/room/vinxa-${Math.random().toString(36).substring(7)}`}
                    className={`w-full text-[11px] px-2 py-1.5 border rounded font-mono ${
                      darkMode ? "bg-slate-900 border-slate-700 text-slate-400" : "bg-white border-slate-300 text-slate-600"
                    }`}
                  />
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(`${window.location.origin}/room/vinxa-live`);
                      setPairLinkCopied(true);
                      setTimeout(() => setPairLinkCopied(false), 2000);
                    }}
                    className="px-3 py-1.5 bg-indigo-600 text-white rounded text-[11px] font-medium shrink-0"
                  >
                    {pairLinkCopied ? "Copied!" : "Copy"}
                  </button>
                </div>
              </div>
            </div>
            <div className="pt-2">
              <button
                onClick={() => setShowDeviceModal(false)}
                className={`w-full px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors border ${
                  darkMode ? "bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700" : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200"
                }`}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SHAREABLE READ-ONLY LINK MODAL */}
      {showShareModal && selectedMeeting && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className={`rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 border ${
            darkMode ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200 text-slate-900"
          }`}>
            <div className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto ${
              darkMode ? "bg-indigo-950 text-indigo-400" : "bg-indigo-50 text-indigo-600"
            }`}>
              <Share2 className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="font-bold text-lg">Shareable Read-Only Link</h3>
              <p className={`text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                Anyone with this link can view the executive summary, decisions, and transcript without editing permissions.
              </p>
            </div>
            <div className="space-y-2">
              <div className="flex items-center space-x-2">
                <input
                  type="text"
                  readOnly
                  value={`${window.location.origin}/meeting/${selectedMeeting.id}`}
                  className={`w-full text-xs px-3 py-2 border rounded-lg font-mono ${
                    darkMode ? "bg-slate-800 border-slate-700 text-slate-300" : "bg-slate-50 border-slate-200 text-slate-600"
                  }`}
                />
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(`${window.location.origin}/meeting/${selectedMeeting.id}`);
                    setShareLinkCopied(true);
                  }}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center space-x-1 shrink-0"
                >
                  {shareLinkCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{shareLinkCopied ? "Copied!" : "Copy"}</span>
                </button>
              </div>
            </div>
            <div className="pt-2">
              <button
                onClick={() => setShowShareModal(false)}
                className={`w-full px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors border ${
                  darkMode ? "bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700" : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200"
                }`}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <VinxaApp />
    </ErrorBoundary>
  );
}
