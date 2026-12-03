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
  Shield,
  Settings,
  ChevronRight,
  ChevronDown,
  Calendar,
  Check,
  RefreshCw,
  MessageSquare,
  X,
  Sun,
  Moon,
  Wifi,
  Cast,
  StopCircle,
  Volume2,
  Lock,
  User,
  Mail,
  LogOut,
  Key,
  LayoutGrid,
  History,
  ListChecks,
  BookUser,
  Bell,
  FileCheck,
  Sliders,
  Menu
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
import { SpeakerPill } from "./components/SpeakerPill";
import { AudioWaveformBar } from "./components/AudioWaveformBar";
import { SummarySkeleton } from "./components/SummarySkeleton";
import { BrandMark } from "./components/BrandMark";
import { FloatingAssistant } from "./components/FloatingAssistant";
import { AskMeetingsDrawer } from "./components/AskMeetingsDrawer";
import { LandingPage } from "./components/LandingPage";
import { exportMeetingToPdf } from "./utils/exportMeetingPdf";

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
  isSystemNote?: boolean;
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

interface ContactPerson {
  id: string;
  name: string;
  role: string;
  email: string;
}

const DEFAULT_CONTACTS: ContactPerson[] = [
  { id: "c1", name: "Priya Sharma", role: "Engineering Lead", email: "priya@vinxalive.app" },
  { id: "c2", name: "Alex Chen", role: "Systems Architect", email: "alex@vinxalive.app" },
  { id: "c3", name: "Neha Verma", role: "Product Manager", email: "neha@vinxalive.app" },
  { id: "c4", name: "Rahul Mehta", role: "Product Designer", email: "rahul@vinxalive.app" }
];

const PRESET_MEETINGS: MeetingRecord[] = [
  {
    id: "preset-1",
    title: "Vinxa Live — Architecture & Product Sync",
    date: "2026-12-02 10:30 AM",
    duration: "14:25",
    participants: ["Aditya", "Priya Sharma", "Rahul Mehta", "Neha Verma"],
    transcript: [
      {
        id: "t1",
        speaker: "Neha Verma",
        text: "Good morning team. Let's review the product roadmap for Vinxa Live before our release.",
        timestamp: "10:30:12"
      },
      {
        id: "t2",
        speaker: "Aditya",
        text: "Morning. Secure sign-in and cloud meeting sync are fully operational across sessions.",
        timestamp: "10:30:45"
      },
      {
        id: "t3",
        speaker: "Rahul Mehta",
        text: "The Bento workspace layout and inline speaker renaming keep the review flow super clean.",
        timestamp: "10:31:20"
      },
      {
        id: "t4",
        speaker: "Priya Sharma",
        text: "Automated meeting summarization and structured action extraction are ready for review.",
        timestamp: "10:32:05"
      }
    ],
    summary:
      "Reviewed Vinxa Live account security, real-time transcription pipeline, and cloud meeting persistence.",
    keyTopics: ["Account Security", "Cloud Sync", "Real-Time Transcription", "Speaker Identification"],
    decisions: [
      "Approved email and Google account authentication.",
      "Confirmed cloud persistence for meeting transcripts and summaries."
    ],
    actionItems: [
      { id: "a1", task: "Verify login persistence across sessions", assignee: "Aditya", deadline: "Today, 14:00", completed: true },
      { id: "a2", task: "Prepare product walkthrough script", assignee: "Neha Verma", deadline: "Today, 16:00", completed: false }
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
        <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-4 text-center">
            <AlertCircle className="w-9 h-9 text-rose-400 mx-auto" />
            <h2 className="text-base font-semibold">Something went wrong</h2>
            <p className="text-xs text-zinc-400 break-words">{this.state.errorMessage}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium"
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
  // Auth state
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [showAuthPortal, setShowAuthPortal] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [signupUsername, setSignupUsername] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupConfirm, setSignupConfirm] = useState("");
  const [authError, setAuthError] = useState("");

  // Settings Modal with Column-Wise Options (User Info, Privacy Policy, Preferences, Terms)
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [settingsTab, setSettingsTab] = useState<"user" | "privacy" | "preferences" | "terms" | null>(null);
  const [showAskMeetingsDrawer, setShowAskMeetingsDrawer] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [exportStatus, setExportStatus] = useState<"" | "pdf" | "md">("");
  const [updateUsername, setUpdateUsername] = useState("");
  const [currentPasswordInput, setCurrentPasswordInput] = useState("");
  const [newPasswordInput, setNewPasswordInput] = useState("");
  const [settingsError, setSettingsError] = useState("");
  const [settingsSuccess, setSettingsSuccess] = useState("");
  const [syncNotice, setSyncNotice] = useState("");
  const [autoSummarize, setAutoSummarize] = useState(true);
  const [defaultCaptureSource, setDefaultCaptureSource] = useState<"microphone" | "tab">("microphone");

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem("vinxa_dark_mode");
    return saved ? JSON.parse(saved) : true;
  });

  useEffect(() => {
    localStorage.setItem("vinxa_dark_mode", JSON.stringify(darkMode));
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  // Navigation & View State
  const [currentView, setCurrentView] = useState<
    "dashboard" | "live" | "review" | "history" | "tasks" | "contacts"
  >("dashboard");
  const [meetings, setMeetings] = useState<MeetingRecord[]>(PRESET_MEETINGS);
  const [selectedMeeting, setSelectedMeeting] = useState<MeetingRecord | null>(null);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Contacts & Task Filter State
  const [contacts, setContacts] = useState<ContactPerson[]>(() => {
    const saved = localStorage.getItem("vinxa_contacts");
    return saved ? JSON.parse(saved) : DEFAULT_CONTACTS;
  });
  const [newContactName, setNewContactName] = useState("");
  const [newContactRole, setNewContactRole] = useState("");
  const [newContactEmail, setNewContactEmail] = useState("");
  const [taskFilter, setTaskFilter] = useState<"all" | "open" | "completed">("all");

  useEffect(() => {
    localStorage.setItem("vinxa_contacts", JSON.stringify(contacts));
  }, [contacts]);

  // Start Live Meeting Popup Modal & Launch Alert State
  const [showStartModal, setShowStartModal] = useState(false);
  const [launchTitle, setLaunchTitle] = useState("");
  const [launchSelectedPeople, setLaunchSelectedPeople] = useState<string[]>(["Priya Sharma", "Alex Chen"]);
  const [launchCustomPerson, setLaunchCustomPerson] = useState("");
  const [launchSource, setLaunchSource] = useState<"microphone" | "tab">("microphone");
  const [launchError, setLaunchError] = useState("");
  const [liveAlert, setLiveAlert] = useState<{ title: string; connectedWith: string[] } | null>(null);

  // Live Meeting State
  const [meetingTitle, setMeetingTitle] = useState(
    () => `Product Sync — ${new Date().toLocaleDateString()}`
  );
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioSource, setAudioSource] = useState<"microphone" | "tab" | "simulation">("microphone");

  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [activeTabPanel, setActiveTabPanel] = useState<"transcript" | "notes" | "participants">("transcript");
  const [lastSpeechActivity, setLastSpeechActivity] = useState<number>(0);
  const [manualUtterance, setManualUtterance] = useState("");
  const [interimCaption, setInterimCaption] = useState("");

  const [isSharingTab, setIsSharingTab] = useState(false);
  const [sharedStream, setSharedStream] = useState<MediaStream | null>(null);
  const sharedVideoRef = useRef<HTMLVideoElement>(null);

  const [connectedDevices, setConnectedDevices] = useState<ConnectedDevice[]>([
    { id: "dev-1", name: "Host Workstation", type: "laptop", status: "connected", battery: "98%" },
    { id: "dev-2", name: "Priya Sharma", type: "tablet", status: "connected", battery: "89%" },
    { id: "dev-3", name: "Alex Chen", type: "laptop", status: "connected", battery: "84%" }
  ]);
  const [showDeviceModal, setShowDeviceModal] = useState(false);
  const [newDeviceCode, setNewDeviceCode] = useState("");

  const [participants, setParticipants] = useState<string[]>([
    "You (Host)",
    "Priya Sharma",
    "Alex Chen"
  ]);
  const [newParticipantName, setNewParticipantName] = useState("");
  const [showAddParticipant, setShowAddParticipant] = useState(false);

  const [transcript, setTranscript] = useState<TranscriptItem[]>([]);
  const [summaryPreview, setSummaryPreview] = useState<string>(
    "Waiting for speech before generating live notes..."
  );
  const [liveActionItems, setLiveActionItems] = useState<string[]>([]);

  const [qaQuestion, setQaQuestion] = useState("");
  const [qaAnswer, setQaAnswer] = useState("");
  const [qaLoading, setQaLoading] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [filterSentiment, setFilterSentiment] = useState("All");
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareLinkCopied, setShareLinkCopied] = useState(false);
  const [pairLinkCopied, setPairLinkCopied] = useState(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recognitionRef = useRef<any>(null);
  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const isRecordingRef = useRef(isRecording);
  const isPausedRef = useRef(isPaused);
  const isMicMutedRef = useRef(isMicMuted);
  const interimFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingInterimRef = useRef<string>("");
  const committedInterimRef = useRef<string>("");
  const fallbackRecorderRef = useRef<MediaRecorder | null>(null);
  const fallbackStreamRef = useRef<MediaStream | null>(null);
  const fallbackAudioCtxRef = useRef<AudioContext | null>(null);
  const fallbackVadTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const chunkHasSpeechRef = useRef<boolean>(false);

  useEffect(() => {
    isRecordingRef.current = isRecording;
  }, [isRecording]);

  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  useEffect(() => {
    isMicMutedRef.current = isMicMuted;
    if (isMicMuted) {
      if (interimFlushTimerRef.current) {
        clearTimeout(interimFlushTimerRef.current);
        interimFlushTimerRef.current = null;
      }
      pendingInterimRef.current = "";
      setInterimCaption("");
    }
  }, [isMicMuted]);

  useEffect(() => {
    if (!liveAlert) return;
    const timeout = setTimeout(() => setLiveAlert(null), 6500);
    return () => clearTimeout(timeout);
  }, [liveAlert]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        const displayUsername = fbUser.displayName || fbUser.email?.split("@")[0] || "User";
        const formattedCreated = fbUser.metadata.creationTime
          ? new Date(fbUser.metadata.creationTime).toLocaleDateString()
          : new Date().toLocaleDateString();
        const account: UserAccount = {
          uid: fbUser.uid,
          username: displayUsername,
          email: fbUser.email || "",
          createdAt: formattedCreated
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
          setSyncNotice("");
        } catch (error) {
          console.warn("Unable to sync profile:", error);
        }
      } else {
        setCurrentUser(null);
      }
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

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
        setSyncNotice("");
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, "meetings");
        } catch {
          setSyncNotice(
            "Cloud sync is currently restricted for this account. Session changes remain active locally."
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
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRecording, isPaused]);

  const formatTime = (totalSecs: number) => {
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  // Auth Handlers
  const formatAuthError = (err: any) => {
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
      return "This sign-in method is currently unavailable. Please try Google Sign-In or contact support.";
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
      setAuthError("Please enter your full name.");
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
      setAuthError(formatAuthError(err));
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
      setAuthError(formatAuthError(err));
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
      setAuthError(formatAuthError(err));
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
      setSettingsError("Display name cannot be empty.");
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
          // Handled gracefully
        }
      }

      setCurrentUser({
        ...currentUser,
        username: updateUsername.trim()
      });
      setSettingsSuccess("Account details updated successfully.");
      setCurrentPasswordInput("");
      setNewPasswordInput("");
    } catch (err: any) {
      setSettingsError(formatAuthError(err));
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setCurrentUser(null);
    setShowSettingsModal(false);
    setShowAuthPortal(false);
    setCurrentView("dashboard");
  };

  const openSettings = (tab: "user" | "privacy" | "preferences" | "terms" | null = null) => {
    setSettingsTab(tab);
    setSettingsError("");
    setSettingsSuccess("");
    setShowSettingsModal(true);
    setMobileMenuOpen(false);
  };

  // Start Live Meeting Popup Handler
  const openStartMeetingPopup = () => {
    setLaunchTitle(meetingTitle.trim() || `Team Sync — ${new Date().toLocaleDateString()}`);
    setLaunchSource(defaultCaptureSource);
    setLaunchError("");
    setShowStartModal(true);
  };

  const toggleLaunchPerson = (name: string) => {
    setLaunchSelectedPeople((prev) =>
      prev.includes(name) ? prev.filter((p) => p !== name) : [...prev, name]
    );
  };

  const handleAddLaunchPerson = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = launchCustomPerson.trim();
    if (!trimmed) return;
    if (!launchSelectedPeople.includes(trimmed)) {
      setLaunchSelectedPeople((prev) => [...prev, trimmed]);
    }
    setLaunchCustomPerson("");
  };

  const confirmAndStartLiveMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    setLaunchError("");

    const finalTitle = launchTitle.trim();
    if (!finalTitle) {
      setLaunchError("Please enter a name for the meeting.");
      return;
    }

    if (launchSelectedPeople.length === 0) {
      setLaunchError("Please select or enter at least one person to connect with.");
      return;
    }

    const hostLabel = currentUser ? `${currentUser.username} (Host)` : "You (Host)";
    const updatedParticipants = [hostLabel, ...launchSelectedPeople];

    setMeetingTitle(finalTitle);
    setParticipants(updatedParticipants);
    setAudioSource(launchSource);
    setConnectedDevices([
      {
        id: "dev-host",
        name: currentUser ? currentUser.username : "Host Workstation",
        type: "laptop",
        status: "connected",
        battery: "98%"
      },
      ...launchSelectedPeople.map((person, idx) => ({
        id: `dev-peer-${idx}-${Date.now()}`,
        name: person,
        type: (idx % 2 === 0 ? "laptop" : "tablet") as "laptop" | "tablet",
        status: "connected" as const,
        battery: `${92 - idx * 4}%`
      }))
    ]);

    setShowStartModal(false);
    setLiveAlert({
      title: finalTitle,
      connectedWith: launchSelectedPeople
    });

    startLiveMeetingSession(finalTitle, launchSelectedPeople);

    if (launchSource === "tab") {
      await startTabSharing();
    }
  };

  // Tab sharing
  const startTabSharing = async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: "browser" } as any,
        audio: true
      });
      setSharedStream(stream);
      setIsSharingTab(true);
      setAudioSource("tab");

      stream.getVideoTracks()[0].onended = () => {
        stopTabSharing();
      };

      const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      setTranscript((prev) => [
        ...prev,
        {
          id: "tab-share-" + Date.now(),
          speaker: "System",
          text: "Browser tab / screen sharing started.",
          timestamp: timeStr,
          isSystemNote: true
        }
      ]);
    } catch (err) {
      console.warn("Tab sharing canceled or blocked:", err);
    }
  };

  const stopTabSharing = () => {
    if (sharedStream) {
      sharedStream.getTracks().forEach((track) => track.stop());
      setSharedStream(null);
    }
    setIsSharingTab(false);
    const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    setTranscript((prev) => [
      ...prev,
      {
        id: "tab-stop-" + Date.now(),
        speaker: "System",
        text: "Browser tab / screen sharing stopped.",
        timestamp: timeStr,
        isSystemNote: true
      }
    ]);
  };

  const stopSpeechEngines = () => {
    if (interimFlushTimerRef.current) {
      clearTimeout(interimFlushTimerRef.current);
      interimFlushTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    if (fallbackVadTimerRef.current) {
      clearInterval(fallbackVadTimerRef.current);
      fallbackVadTimerRef.current = null;
    }
    if (fallbackRecorderRef.current && fallbackRecorderRef.current.state !== "inactive") {
      try {
        fallbackRecorderRef.current.stop();
      } catch {}
      fallbackRecorderRef.current = null;
    }
    if (fallbackStreamRef.current) {
      fallbackStreamRef.current.getTracks().forEach((t) => t.stop());
      fallbackStreamRef.current = null;
    }
    if (fallbackAudioCtxRef.current && fallbackAudioCtxRef.current.state !== "closed") {
      fallbackAudioCtxRef.current.close().catch(() => {});
      fallbackAudioCtxRef.current = null;
    }
    pendingInterimRef.current = "";
    committedInterimRef.current = "";
    setInterimCaption("");
  };

  const appendSpokenLine = (spokenText: string) => {
    const clean = spokenText.trim();
    if (!clean) return;
    setLastSpeechActivity(Date.now());
    const timeStr = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
    const activeSpeaker = currentUser ? currentUser.username : "You (Host)";
    setTranscript((prev) => [
      ...prev,
      {
        id: "utt-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
        speaker: activeSpeaker,
        text: clean,
        timestamp: timeStr
      }
    ]);
    setSummaryPreview(
      `Capturing live speech from ${activeSpeaker}. Full summary will be organized when the meeting ends.`
    );
  };

  const startChunkedSpeechFallback = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!isRecordingRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      fallbackStreamRef.current = stream;

      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioContextClass();
      fallbackAudioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const timeDomain = new Float32Array(analyser.fftSize);

      fallbackVadTimerRef.current = setInterval(() => {
        if (!isRecordingRef.current || isPausedRef.current || isMicMutedRef.current) return;
        analyser.getFloatTimeDomainData(timeDomain);
        let sumSq = 0;
        for (let i = 0; i < timeDomain.length; i++) {
          sumSq += timeDomain[i] * timeDomain[i];
        }
        const rms = Math.sqrt(sumSq / timeDomain.length);
        if (rms > 0.018) {
          chunkHasSpeechRef.current = true;
          setLastSpeechActivity(Date.now());
        }
      }, 60);

      const preferredMime = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
      fallbackRecorderRef.current = recorder;

      recorder.ondataavailable = async (ev: BlobEvent) => {
        const spokeInWindow = chunkHasSpeechRef.current;
        chunkHasSpeechRef.current = false;
        if (
          !spokeInWindow ||
          !isRecordingRef.current ||
          isPausedRef.current ||
          isMicMutedRef.current ||
          ev.data.size < 1500
        ) {
          return;
        }
        try {
          const buffer = await ev.data.arrayBuffer();
          const bytes = new Uint8Array(buffer);
          let binary = "";
          for (let i = 0; i < bytes.byteLength; i++) {
            binary += String.fromCharCode(bytes[i]);
          }
          const audioBase64 = btoa(binary);
          const res = await fetch("/api/gemini/transcribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              audioBase64,
              mimeType: ev.data.type || "audio/webm"
            })
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.text && data.text.trim()) {
              appendSpokenLine(data.text);
            }
          }
        } catch (err) {
          console.warn("Speech chunk transcribe error:", err);
        }
      };

      // Capture 1.8s windows (< 2s latency) and only transmit when VAD detects actual voice
      recorder.start(1800);
    } catch (err) {
      console.warn("Microphone fallback unavailable:", err);
    }
  };

  const startLiveMeetingSession = (_activeTitle: string, _connectedPeople: string[]) => {
    stopSpeechEngines();
    setIsRecording(true);
    isRecordingRef.current = true;
    setIsPaused(false);
    isPausedRef.current = false;
    setIsMicMuted(false);
    isMicMutedRef.current = false;
    setRecordingSeconds(0);
    setLastSpeechActivity(0);
    setTranscript([]);
    setInterimCaption("");
    setLiveActionItems([]);
    setSummaryPreview("Waiting for someone to speak before transcribing...");
    setCurrentView("live");

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (SpeechRecognition) {
      const startWebSpeech = () => {
        try {
          const recognition = new SpeechRecognition();
          recognition.continuous = true;
          recognition.interimResults = true;
          recognition.maxAlternatives = 1;
          recognition.lang = "en-US";

          recognition.onresult = (event: any) => {
            if (isPausedRef.current || isMicMutedRef.current) return;

            let finalChunk = "";
            let interimChunk = "";

            for (let i = event.resultIndex; i < event.results.length; ++i) {
              const phrase = event.results[i][0]?.transcript || "";
              if (event.results[i].isFinal) {
                finalChunk += " " + phrase;
              } else {
                interimChunk += " " + phrase;
              }
            }

            const cleanFinal = finalChunk.trim();
            const cleanInterim = interimChunk.trim();

            if (cleanFinal) {
              if (interimFlushTimerRef.current) {
                clearTimeout(interimFlushTimerRef.current);
                interimFlushTimerRef.current = null;
              }
              let textToAppend = cleanFinal;
              const alreadyCommitted = committedInterimRef.current;
              if (alreadyCommitted) {
                if (cleanFinal.toLowerCase().startsWith(alreadyCommitted.toLowerCase())) {
                  textToAppend = cleanFinal.slice(alreadyCommitted.length).trim();
                }
                committedInterimRef.current = "";
              }
              pendingInterimRef.current = "";
              setInterimCaption("");
              if (textToAppend) {
                appendSpokenLine(textToAppend);
              }
            } else if (cleanInterim) {
              setLastSpeechActivity(Date.now());
              const alreadyCommitted = committedInterimRef.current;
              const visibleInterim =
                alreadyCommitted &&
                cleanInterim.toLowerCase().startsWith(alreadyCommitted.toLowerCase())
                  ? cleanInterim.slice(alreadyCommitted.length).trim()
                  : cleanInterim;

              pendingInterimRef.current = visibleInterim;
              setInterimCaption(visibleInterim);

              if (interimFlushTimerRef.current) {
                clearTimeout(interimFlushTimerRef.current);
              }
              // Commit spoken phrase within <= 1.6s (< 2s latency target) if Web Speech delays finality
              interimFlushTimerRef.current = setTimeout(() => {
                if (
                  !isRecordingRef.current ||
                  isPausedRef.current ||
                  isMicMutedRef.current
                ) {
                  return;
                }
                const buffered = pendingInterimRef.current.trim();
                if (buffered) {
                  committedInterimRef.current = cleanInterim;
                  pendingInterimRef.current = "";
                  setInterimCaption("");
                  appendSpokenLine(buffered);
                }
              }, 1600);
            }
          };

          recognition.onerror = (ev: any) => {
            if (ev?.error === "service-not-allowed" || ev?.error === "not-allowed") {
              recognition.onend = null;
              startChunkedSpeechFallback();
            }
          };

          recognition.onend = () => {
            if (isRecordingRef.current) {
              committedInterimRef.current = "";
              pendingInterimRef.current = "";
              setInterimCaption("");
              setTimeout(() => {
                if (isRecordingRef.current) {
                  startWebSpeech();
                }
              }, 150);
            }
          };

          recognition.start();
          recognitionRef.current = recognition;
        } catch (e) {
          console.warn("Speech API start failed, switching to audio chunk VAD:", e);
          startChunkedSpeechFallback();
        }
      };

      startWebSpeech();
    } else {
      startChunkedSpeechFallback();
    }
  };

  const handleAddManualUtterance = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualUtterance.trim()) return;
    setLastSpeechActivity(Date.now());
    const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    setTranscript((prev) => [
      ...prev,
      {
        id: "note-" + Date.now(),
        speaker: currentUser ? currentUser.username : "You (Host)",
        text: manualUtterance.trim(),
        timestamp: timeStr
      }
    ]);
    setManualUtterance("");
  };

  // Inline Speaker Renaming (Live + Review)
  const handleRenameLiveSpeaker = (
    itemId: string,
    oldName: string,
    newName: string,
    scope: "all" | "single"
  ) => {
    setTranscript((prev) =>
      prev.map((item) => {
        if (scope === "all" ? item.speaker === oldName : item.id === itemId) {
          return { ...item, speaker: newName };
        }
        return item;
      })
    );
    if (scope === "all") {
      setParticipants((prev) =>
        Array.from(new Set(prev.map((p) => (p === oldName ? newName : p))))
      );
    }
  };

  const handleRenameReviewSpeaker = async (
    itemId: string,
    oldName: string,
    newName: string,
    scope: "all" | "single"
  ) => {
    if (!selectedMeeting) return;
    const updatedTranscript = selectedMeeting.transcript.map((item) => {
      if (scope === "all" ? item.speaker === oldName : item.id === itemId) {
        return { ...item, speaker: newName };
      }
      return item;
    });
    const updatedParticipants =
      scope === "all"
        ? Array.from(
            new Set(
              selectedMeeting.participants.map((p) => (p === oldName ? newName : p))
            )
          )
        : selectedMeeting.participants;

    const updatedMeeting: MeetingRecord = {
      ...selectedMeeting,
      transcript: updatedTranscript,
      participants: updatedParticipants
    };

    setSelectedMeeting(updatedMeeting);
    setMeetings((prev) => prev.map((m) => (m.id === updatedMeeting.id ? updatedMeeting : m)));

    if (currentUser && updatedMeeting.id !== "preset-1") {
      try {
        await updateDoc(doc(db, "meetings", updatedMeeting.id), {
          transcript: updatedTranscript,
          participants: updatedParticipants
        });
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.UPDATE, `meetings/${updatedMeeting.id}`);
        } catch {
          setSyncNotice("Speaker updated locally. Cloud sync is currently restricted.");
        }
      }
    }
  };

  const stopRecording = async () => {
    const trailingSpeech = pendingInterimRef.current.trim();
    setIsRecording(false);
    isRecordingRef.current = false;
    setIsPaused(false);
    setLiveAlert(null);
    if (isSharingTab) {
      stopTabSharing();
    }
    stopSpeechEngines();

    const mergedTranscript = [...transcript];
    if (trailingSpeech) {
      mergedTranscript.push({
        id: "utt-end-" + Date.now(),
        speaker: currentUser ? currentUser.username : "You (Host)",
        text: trailingSpeech,
        timestamp: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit"
        })
      });
    }

    const finalTranscript =
      mergedTranscript.length > 0
        ? mergedTranscript
        : [
            {
              id: "d1",
              speaker: currentUser ? currentUser.username : "You",
              text: "No spoken audio was captured during this session.",
              timestamp: new Date().toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit"
              })
            }
          ];

    const draftId = "meeting-" + Date.now();
    const draftRecord: MeetingRecord = {
      id: draftId,
      title: meetingTitle,
      date: new Date().toLocaleString(),
      duration: formatTime(recordingSeconds),
      participants: participants,
      transcript: finalTranscript,
      summary: "",
      keyTopics: [],
      decisions: [],
      actionItems: [],
      sentiment: "Productive"
    };

    setSelectedMeeting(draftRecord);
    setCurrentView("review");
    setIsSummarizing(autoSummarize);

    let summaryResult = {
      summary:
        "Session recorded and transcribed. Participants reviewed milestones, confirmed alignment, and logged follow-up tasks.",
      keyTopics: ["Milestone Review", "Team Alignment", "Deliverables"],
      decisions: ["Approved weekly milestones and task ownership."],
      actionItems: [
        {
          id: "ai-1",
          task: "Review conference transcript and share deliverables",
          assignee: currentUser ? currentUser.username : "Host",
          deadline: "Tomorrow",
          completed: false
        }
      ],
      sentiment: "Productive"
    };

    if (autoSummarize) {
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
          summaryResult = {
            summary: data.summary || summaryResult.summary,
            keyTopics: data.keyTopics || summaryResult.keyTopics,
            decisions: data.decisions || summaryResult.decisions,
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
        console.error("Failed to generate meeting summary:", err);
      }
    }

    const newRecord: MeetingRecord = {
      ...draftRecord,
      summary: summaryResult.summary,
      keyTopics: summaryResult.keyTopics,
      decisions: summaryResult.decisions,
      actionItems: summaryResult.actionItems,
      sentiment: summaryResult.sentiment
    };

    setIsSummarizing(false);
    setSelectedMeeting(newRecord);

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
          setSyncNotice(
            "Meeting saved for this session. Cloud sync requires write permissions."
          );
        }
      }
    }

    setMeetings((prev) => {
      const withoutPreset = prev.filter((m) => m.id !== "preset-1");
      return [newRecord, ...withoutPreset];
    });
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
    if (participants.length <= 1) return;
    setParticipants(participants.filter((p) => p !== nameToRemove));
  };

  const handleConnectDevice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeviceCode.trim()) return;
    const newDev: ConnectedDevice = {
      id: "dev-" + Date.now(),
      name: newDeviceCode.trim(),
      type: "laptop",
      status: "connected",
      battery: "94%"
    };
    setConnectedDevices([...connectedDevices, newDev]);
    setParticipants((prev) => [...prev, newDev.name]);
    setNewDeviceCode("");
    setShowDeviceModal(false);
  };

  const handleAddContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContactName.trim()) return;
    const contact: ContactPerson = {
      id: "c-" + Date.now(),
      name: newContactName.trim(),
      role: newContactRole.trim() || "Collaborator",
      email: newContactEmail.trim() || "member@vinxalive.app"
    };
    setContacts((prev) => [contact, ...prev]);
    setNewContactName("");
    setNewContactRole("");
    setNewContactEmail("");
  };

  const handleDeleteContact = (id: string) => {
    setContacts((prev) => prev.filter((c) => c.id !== id));
  };

  const toggleActionItem = async (meetingId: string, actionId: string) => {
    const target =
      meetings.find((m) => m.id === meetingId) ||
      (selectedMeeting?.id === meetingId ? selectedMeeting : null);
    if (!target) return;

    const updatedItems = target.actionItems.map((item) =>
      item.id === actionId ? { ...item, completed: !item.completed } : item
    );
    const updatedMeeting = { ...target, actionItems: updatedItems };

    if (selectedMeeting?.id === meetingId) {
      setSelectedMeeting(updatedMeeting);
    }
    setMeetings((prev) => prev.map((m) => (m.id === meetingId ? updatedMeeting : m)));

    if (currentUser && meetingId !== "preset-1") {
      try {
        await updateDoc(doc(db, "meetings", meetingId), {
          actionItems: updatedItems
        });
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.UPDATE, `meetings/${meetingId}`);
        } catch {
          // Handled gracefully
        }
      }
    }
  };

  const exportMarkdown = (meeting: MeetingRecord) => {
    const md = `# ${meeting.title}
**Date:** ${meeting.date} | **Duration:** ${meeting.duration} | **Sentiment:** ${meeting.sentiment}
**Participants:** ${meeting.participants.join(", ")}

## Executive Summary
${meeting.summary}

## Key Topics
${meeting.keyTopics.map((t) => `- ${t}`).join("\n")}

## Key Decisions
${meeting.decisions.map((d) => `- ${d}`).join("\n")}

## Action Items
${meeting.actionItems.map((a) => `- [${a.completed ? "x" : " "}] ${a.task} (@${a.assignee} - Due: ${a.deadline})`).join("\n")}

## Full Transcript
${meeting.transcript.map((t) => `[${t.timestamp}] **${t.speaker}:** ${t.text}`).join("\n\n")}
`;

    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${meeting.title.replace(/[^a-z0-9]/gi, "_").toLowerCase()}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExportStatus("md");
    setTimeout(() => setExportStatus(""), 2500);
  };

  const handleExportPdf = (meeting: MeetingRecord) => {
    exportMeetingToPdf(meeting);
    setExportStatus("pdf");
    setTimeout(() => setExportStatus(""), 2500);
  };

  const handleDeleteMeeting = async (id: string) => {
    if (currentUser && id !== "preset-1") {
      try {
        await deleteDoc(doc(db, "meetings", id));
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.DELETE, `meetings/${id}`);
        } catch {
          setSyncNotice("Unable to delete from cloud storage.");
        }
      }
    }
    setMeetings((prev) => prev.filter((m) => m.id !== id));
    setConfirmDeleteId(null);
    if (selectedMeeting?.id === id) {
      setSelectedMeeting(null);
      setCurrentView("dashboard");
    }
  };

  const handleAskMeeting = async (e: React.FormEvent) => {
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
    } catch {
      setQaAnswer("Unable to reach meeting search service.");
    } finally {
      setQaLoading(false);
    }
  };

  const filteredMeetings = meetings.filter((m) => {
    const matchesSearch =
      m.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.summary.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.participants.some((p) => p.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesSentiment = filterSentiment === "All" || m.sentiment === filterSentiment;
    return matchesSearch && matchesSentiment;
  });

  const allActionItems = meetings.flatMap((m) =>
    m.actionItems.map((act) => ({ ...act, meetingId: m.id, meetingTitle: m.title }))
  );
  const completedTasksCount = allActionItems.filter((a) => a.completed).length;
  const openTasksCount = allActionItems.length - completedTasksCount;
  const filteredActionItems = allActionItems.filter((item) => {
    if (taskFilter === "open") return !item.completed;
    if (taskFilter === "completed") return item.completed;
    return true;
  });

  if (!authReady) {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-[#09090B] text-zinc-900 dark:text-zinc-100 flex items-center justify-center p-4">
        <div className="flex flex-col items-center space-y-3">
          <BrandMark className="w-10 h-10" />
          <p className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
            Loading workspace...
          </p>
        </div>
      </div>
    );
  }

  // LANDING PAGE & AUTH PORTAL
  if (!currentUser) {
    if (!showAuthPortal) {
      return (
        <LandingPage
          onOpenAuth={(mode) => {
            setAuthMode(mode);
            setAuthError("");
            setShowAuthPortal(true);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode(!darkMode)}
        />
      );
    }

    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-[#09090B] text-zinc-900 dark:text-zinc-100 flex flex-col items-center justify-center p-4 selection:bg-indigo-500 selection:text-white">
        <div className="max-w-md w-full mb-3">
          <button
            type="button"
            onClick={() => {
              setAuthError("");
              setShowAuthPortal(false);
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to overview</span>
          </button>
        </div>
        <div className="max-w-md w-full bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800/90 rounded-xl p-7 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <BrandMark className="w-8 h-8 shrink-0" />
              <div>
                <h1 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                  Vinxa Live
                </h1>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Live Meeting & Notes Workspace
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition-colors"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          <div className="grid grid-cols-2 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => {
                setAuthMode("login");
                setAuthError("");
              }}
              className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                authMode === "login"
                  ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode("signup");
                setAuthError("");
              }}
              className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                authMode === "signup"
                  ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              }`}
            >
              Create Account
            </button>
          </div>

          {authError && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-300 rounded-lg text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          {authMode === "login" ? (
            <form onSubmit={handleLogin} className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 w-4 h-4 text-zinc-400" />
                  <input
                    type="email"
                    placeholder="name@company.com"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 rounded-lg text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 w-4 h-4 text-zinc-400" />
                  <input
                    type="password"
                    placeholder="Enter password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 rounded-lg text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-medium rounded-lg text-sm transition-colors"
              >
                {authBusy ? "Signing in..." : "Sign In"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSignup} className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Full Name
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-2.5 w-4 h-4 text-zinc-400" />
                  <input
                    type="text"
                    placeholder="Aditya Gupta"
                    value={signupUsername}
                    onChange={(e) => setSignupUsername(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 rounded-lg text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 w-4 h-4 text-zinc-400" />
                  <input
                    type="email"
                    placeholder="name@company.com"
                    value={signupEmail}
                    onChange={(e) => setSignupEmail(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 rounded-lg text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Password (min 6 characters)
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 w-4 h-4 text-zinc-400" />
                  <input
                    type="password"
                    placeholder="Create password"
                    value={signupPassword}
                    onChange={(e) => setSignupPassword(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 rounded-lg text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 w-4 h-4 text-zinc-400" />
                  <input
                    type="password"
                    placeholder="Confirm password"
                    value={signupConfirm}
                    onChange={(e) => setSignupConfirm(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 rounded-lg text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-medium rounded-lg text-sm transition-colors"
              >
                {authBusy ? "Creating account..." : "Create Account"}
              </button>
            </form>
          )}

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-zinc-200 dark:border-zinc-800" />
            <span className="shrink mx-3 text-[11px] text-zinc-400">or</span>
            <div className="flex-grow border-t border-zinc-200 dark:border-zinc-800" />
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={authBusy}
            className="w-full py-2.5 bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 disabled:opacity-60 text-zinc-800 dark:text-zinc-200 font-medium rounded-lg text-sm border border-zinc-200 dark:border-zinc-800 transition-colors flex items-center justify-center gap-2"
          >
            <Shield className="w-4 h-4 text-indigo-500" />
            <span>Continue with Google</span>
          </button>

          <p className="text-[11px] text-center text-zinc-500 dark:text-zinc-500 pt-2 border-t border-zinc-200 dark:border-zinc-800/80">
            Encrypted workspace with automatic cloud backup
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-[#09090B] text-zinc-900 dark:text-zinc-100 flex selection:bg-indigo-500 selection:text-white">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#0D0D10] no-print">
        <div className="h-14 px-4 border-b border-zinc-200 dark:border-zinc-800/80 flex items-center">
          <button
            type="button"
            onClick={() => setCurrentView("dashboard")}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
          >
            <BrandMark className="w-7 h-7 shrink-0" />
            <span className="font-semibold text-sm tracking-tight text-zinc-900 dark:text-zinc-100">
              Vinxa Live
            </span>
          </button>
        </div>

        <div className="p-3 flex-1 space-y-1">
          <button
            type="button"
            onClick={() => setCurrentView("dashboard")}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              currentView === "dashboard"
                ? "bg-zinc-100 dark:bg-zinc-800/90 text-zinc-900 dark:text-zinc-100"
                : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100/70 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-200"
            }`}
          >
            <LayoutGrid className="w-4 h-4 shrink-0" />
            <span>Dashboard</span>
          </button>

          <button
            type="button"
            onClick={() => setCurrentView("history")}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              currentView === "history"
                ? "bg-zinc-100 dark:bg-zinc-800/90 text-zinc-900 dark:text-zinc-100"
                : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100/70 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-200"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <History className="w-4 h-4 shrink-0" />
              <span>Meetings</span>
            </span>
            <span className="font-mono tabular-nums text-[11px] text-zinc-400">
              {meetings.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setCurrentView("tasks")}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              currentView === "tasks"
                ? "bg-zinc-100 dark:bg-zinc-800/90 text-zinc-900 dark:text-zinc-100"
                : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100/70 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-200"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <ListChecks className="w-4 h-4 shrink-0" />
              <span>Action Items</span>
            </span>
            <span className="font-mono tabular-nums text-[11px] text-zinc-400">
              {openTasksCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setCurrentView("contacts")}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              currentView === "contacts"
                ? "bg-zinc-100 dark:bg-zinc-800/90 text-zinc-900 dark:text-zinc-100"
                : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100/70 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-200"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <BookUser className="w-4 h-4 shrink-0" />
              <span>Contacts</span>
            </span>
            <span className="font-mono tabular-nums text-[11px] text-zinc-400">
              {contacts.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowAskMeetingsDrawer(true)}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              showAskMeetingsDrawer
                ? "bg-indigo-600/10 text-indigo-600 dark:text-indigo-400"
                : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100/70 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-200"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <MessageSquare className="w-4 h-4 shrink-0" />
              <span>Ask Meetings</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => openSettings("privacy")}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100/70 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-200 transition-colors whitespace-nowrap"
          >
            <Shield className="w-4 h-4 shrink-0" />
            <span>Privacy Policy</span>
          </button>

          {isRecording && (
            <button
              type="button"
              onClick={() => setCurrentView("live")}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                currentView === "live"
                  ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20"
                  : "text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
              }`}
            >
              <span className="flex items-center gap-2">
                <Mic className="w-4 h-4 shrink-0" />
                <span>Live Room</span>
              </span>
              <span className="font-mono tabular-nums text-[11px]">
                {formatTime(recordingSeconds)}
              </span>
            </button>
          )}
        </div>

        <div className="p-3 border-t border-zinc-200 dark:border-zinc-800/80 space-y-2">
          <div className="px-2 py-1.5">
            <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
              {currentUser.username}
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
              {currentUser.email}
            </p>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => openSettings(null)}
              className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition-colors"
              title="Settings"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Settings</span>
            </button>
            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition-colors"
              title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
              aria-label="Toggle color theme"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-rose-500 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition-colors"
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="h-14 border-b border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#0D0D10] sticky top-0 z-30 px-4 sm:px-6 flex items-center justify-between gap-3 no-print">
          {/* Left: Brand on mobile/tablet & Desktop Workspace Nav Links */}
          <div className="flex items-center gap-5 min-w-0">
            <button
              type="button"
              onClick={() => {
                setCurrentView("dashboard");
                setMobileMenuOpen(false);
              }}
              className="lg:hidden flex items-center gap-2 shrink-0 whitespace-nowrap"
            >
              <BrandMark className="w-7 h-7 shrink-0" />
              <span className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                Vinxa Live
              </span>
            </button>

            <nav className="hidden md:flex items-center gap-2 lg:gap-3 text-xs font-medium">
              <button
                type="button"
                onClick={() => setCurrentView("dashboard")}
                className={`px-2.5 py-1.5 rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  currentView === "dashboard"
                    ? "text-zinc-900 dark:text-zinc-100 bg-zinc-100 dark:bg-zinc-800/80"
                    : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                }`}
              >
                Dashboard
              </button>
              <button
                type="button"
                onClick={() => setCurrentView("history")}
                className={`px-2.5 py-1.5 rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  currentView === "history"
                    ? "text-zinc-900 dark:text-zinc-100 bg-zinc-100 dark:bg-zinc-800/80"
                    : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                }`}
              >
                Meetings
              </button>
              <button
                type="button"
                onClick={() => setCurrentView("tasks")}
                className={`px-2.5 py-1.5 rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  currentView === "tasks"
                    ? "text-zinc-900 dark:text-zinc-100 bg-zinc-100 dark:bg-zinc-800/80"
                    : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                }`}
              >
                Action Items
              </button>
              <button
                type="button"
                onClick={() => setCurrentView("contacts")}
                className={`px-2.5 py-1.5 rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  currentView === "contacts"
                    ? "text-zinc-900 dark:text-zinc-100 bg-zinc-100 dark:bg-zinc-800/80"
                    : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                }`}
              >
                Contacts
              </button>
              <button
                type="button"
                onClick={() => setShowAskMeetingsDrawer(true)}
                className={`px-2.5 py-1.5 rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  showAskMeetingsDrawer
                    ? "text-indigo-600 dark:text-indigo-400 bg-indigo-500/10"
                    : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Ask Meetings</span>
              </button>
              <button
                type="button"
                onClick={() => openSettings("privacy")}
                className="px-2.5 py-1.5 rounded-md text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0"
              >
                Privacy
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openSettings(null)}
              className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition-colors"
              title="Website & Account Settings"
              aria-label="Open Settings"
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              className="hidden sm:inline-flex lg:hidden p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {isRecording ? (
              <button
                type="button"
                onClick={() => {
                  setCurrentView("live");
                  setMobileMenuOpen(false);
                }}
                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <span>Live</span>
                <span className="font-mono tabular-nums">{formatTime(recordingSeconds)}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  openStartMeetingPopup();
                }}
                className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <VideoIcon className="w-3.5 h-3.5" />
                <span className="hidden xs:inline sm:inline">New Meeting</span>
                <span className="sm:hidden">Meet</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition-colors"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0D0D10] px-4 py-3 space-y-1.5 no-print">
            <button
              type="button"
              onClick={() => {
                setCurrentView("dashboard");
                setMobileMenuOpen(false);
              }}
              className={`w-full min-h-[44px] px-3 rounded-lg flex items-center justify-between text-xs font-medium ${
                currentView === "dashboard"
                  ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                  : "text-zinc-600 dark:text-zinc-400"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <LayoutGrid className="w-4 h-4" />
                <span>Dashboard</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 opacity-60" />
            </button>

            <button
              type="button"
              onClick={() => {
                setCurrentView("history");
                setMobileMenuOpen(false);
              }}
              className={`w-full min-h-[44px] px-3 rounded-lg flex items-center justify-between text-xs font-medium ${
                currentView === "history"
                  ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                  : "text-zinc-600 dark:text-zinc-400"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <History className="w-4 h-4" />
                <span>Meetings</span>
              </span>
              <span className="font-mono tabular-nums text-[11px] text-zinc-400">{meetings.length}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCurrentView("tasks");
                setMobileMenuOpen(false);
              }}
              className={`w-full min-h-[44px] px-3 rounded-lg flex items-center justify-between text-xs font-medium ${
                currentView === "tasks"
                  ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                  : "text-zinc-600 dark:text-zinc-400"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <ListChecks className="w-4 h-4" />
                <span>Action Items</span>
              </span>
              <span className="font-mono tabular-nums text-[11px] text-zinc-400">{openTasksCount}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCurrentView("contacts");
                setMobileMenuOpen(false);
              }}
              className={`w-full min-h-[44px] px-3 rounded-lg flex items-center justify-between text-xs font-medium ${
                currentView === "contacts"
                  ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                  : "text-zinc-600 dark:text-zinc-400"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <BookUser className="w-4 h-4" />
                <span>Contacts</span>
              </span>
              <span className="font-mono tabular-nums text-[11px] text-zinc-400">{contacts.length}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setShowAskMeetingsDrawer(true);
              }}
              className="w-full min-h-[44px] px-3 rounded-lg flex items-center justify-between text-xs font-medium text-indigo-600 dark:text-indigo-400"
            >
              <span className="flex items-center gap-2.5">
                <MessageSquare className="w-4 h-4" />
                <span>Ask Your Meetings</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 opacity-60" />
            </button>

            <button
              type="button"
              onClick={() => openSettings("privacy")}
              className="w-full min-h-[44px] px-3 rounded-lg flex items-center justify-between text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              <span className="flex items-center gap-2.5">
                <Shield className="w-4 h-4" />
                <span>Privacy Policy</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 opacity-60" />
            </button>

            <div className="pt-2 mt-2 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                  {currentUser.username}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                  {currentUser.email}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setDarkMode(!darkMode)}
                  className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400"
                  aria-label="Toggle theme"
                >
                  {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="px-3 py-2 rounded-lg border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-medium flex items-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Workspace Viewport */}
        <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-6 flex flex-col">
          {/* Live Meeting Started Alert Banner */}
          {liveAlert && (
            <div
              role="alert"
              className="mb-4 p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 text-xs flex items-center justify-between gap-3 no-print"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Bell className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <p className="font-semibold truncate">
                    Live meeting started: {liveAlert.title}
                  </p>
                  <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 truncate">
                    Connected with {liveAlert.connectedWith.join(", ")}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLiveAlert(null)}
                className="p-1 rounded hover:bg-emerald-500/20 shrink-0"
                aria-label="Dismiss alert"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {syncNotice && (
            <div className="mb-4 p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs flex items-center justify-between gap-2 no-print">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{syncNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setSyncNotice("")}
                className="hover:opacity-75 shrink-0"
                aria-label="Dismiss notice"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* 1. BENTO DASHBOARD VIEW */}
          {currentView === "dashboard" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              {/* Bento Tile 1: Quick Session Launcher (Full 12 cols) */}
              <section className="lg:col-span-12 p-6 rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2 max-w-2xl">
                  <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Meeting Workspace
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 [text-wrap:balance]">
                    Ready for your next meeting, {currentUser.username}
                  </h1>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Record audio or share a browser tab with real-time speaker identification, inline speaker renaming, and structured meeting summaries.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={openStartMeetingPopup}
                    className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                  >
                    <VideoIcon className="w-4 h-4" />
                    <span>Start Conference</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAskMeetingsDrawer(true)}
                    className="px-4 py-2.5 border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                  >
                    <MessageSquare className="w-4 h-4 text-indigo-500" />
                    <span>Ask Meetings</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentView("contacts")}
                    className="px-4 py-2.5 border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    Manage Contacts
                  </button>
                </div>
              </section>

              {/* Bento Tile 2: Recent Meeting Notes (7 cols) */}
              <section className="lg:col-span-7 rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] flex flex-col">
                <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800/80 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Recent Notes
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCurrentView("history")}
                    className="text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 flex items-center gap-1 whitespace-nowrap"
                  >
                    <span>All Meetings</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80 flex-1">
                  {meetings.slice(0, 5).map((meeting) => (
                    <div
                      key={meeting.id}
                      onClick={() => {
                        setSelectedMeeting(meeting);
                        setCurrentView("review");
                      }}
                      className="px-5 py-4 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors cursor-pointer group space-y-2"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-1">
                          {meeting.title}
                        </h3>
                        <span className="font-mono tabular-nums text-xs text-zinc-500 dark:text-zinc-400 shrink-0">
                          {meeting.duration}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="font-mono tabular-nums">{meeting.date}</span>
                        <span aria-hidden="true">·</span>
                        <span>{meeting.sentiment}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {meeting.participants.length} speakers
                        </span>
                      </div>

                      <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-1">
                        {meeting.summary}
                      </p>

                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {meeting.participants.slice(0, 4).map((p, idx) => (
                          <SpeakerPill key={idx} speaker={p} editable={false} />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Bento Tile 3: Action Items Queue (5 cols) */}
              <section className="lg:col-span-5 rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] flex flex-col">
                <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800/80 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ListChecks className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Action Queue
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCurrentView("tasks")}
                    className="text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 flex items-center gap-1 whitespace-nowrap"
                  >
                    <span>View All</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {allActionItems.length === 0 ? (
                  <div className="p-8 flex-1 flex flex-col items-center justify-center text-center space-y-2">
                    <CheckCircle2 className="w-6 h-6 text-zinc-400" />
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      No action items yet. Start a conference to track tasks automatically.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80 flex-1">
                    {allActionItems.slice(0, 6).map((act) => (
                      <label
                        key={`${act.meetingId}-${act.id}`}
                        className="px-5 py-3.5 flex items-start gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={act.completed}
                          onChange={() => toggleActionItem(act.meetingId, act.id)}
                          className="mt-0.5 h-4 w-4 rounded border-zinc-300 dark:border-zinc-700 text-indigo-600 focus:ring-indigo-500"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <p
                            className={`text-xs font-medium leading-snug ${
                              act.completed
                                ? "line-through text-zinc-400 dark:text-zinc-500"
                                : "text-zinc-900 dark:text-zinc-100"
                            }`}
                          >
                            {act.task}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                            <span>@{act.assignee}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{act.deadline}</span>
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* 2. LIVE MEETING CONFERENCE SUITE */}
          {currentView === "live" && (
            <div className="flex-1 flex flex-col gap-4">
              {/* Top Session Header */}
              <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-medium shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                    <span>REC</span>
                  </span>
                  <input
                    type="text"
                    value={meetingTitle}
                    onChange={(e) => setMeetingTitle(e.target.value)}
                    className="flex-1 min-w-[180px] max-w-md px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-sm font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-mono tabular-nums font-medium text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-zinc-400" />
                    <span>{formatTime(recordingSeconds)}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowDeviceModal(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 transition-colors whitespace-nowrap"
                  >
                    <Wifi className="w-3.5 h-3.5 text-indigo-500" />
                    <span className="font-mono tabular-nums">Devices ({connectedDevices.length})</span>
                  </button>
                </div>
              </div>

              {/* Live Reactive Audio Waveform Bar */}
              <AudioWaveformBar
                isRecording={isRecording}
                isMuted={isMicMuted}
                isPaused={isPaused}
                sharedStream={sharedStream}
                lastActivityTs={lastSpeechActivity}
              />

              {/* Bento Conference Split */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 items-stretch">
                {/* Left Stage */}
                <div className="lg:col-span-7 flex flex-col gap-4">
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] flex flex-col overflow-hidden flex-1 min-h-[400px]">
                    <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800/80 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Cast className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                        <h3 className="font-medium text-xs text-zinc-800 dark:text-zinc-200">
                          {isSharingTab ? "Shared Tab Display" : "Connected Participants"}
                        </h3>
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                        {audioSource}
                      </span>
                    </div>

                    <div className="flex-1 bg-zinc-950 flex items-center justify-center relative overflow-hidden">
                      {isSharingTab ? (
                        <video
                          ref={sharedVideoRef}
                          autoPlay
                          playsInline
                          muted
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 w-full h-full content-center">
                          {connectedDevices.map((dev) => (
                            <div
                              key={dev.id}
                              className="rounded-lg bg-zinc-900 border border-zinc-800 p-5 flex flex-col justify-between h-40"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-mono tabular-nums text-zinc-400">
                                  {dev.type}
                                </span>
                                <span className="text-[11px] font-mono tabular-nums text-zinc-500">
                                  {dev.battery}
                                </span>
                              </div>
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-lg bg-zinc-800 border border-zinc-700 flex items-center justify-center text-zinc-100 font-semibold text-sm">
                                  {dev.name.charAt(0)}
                                </div>
                                <div>
                                  <p className="text-xs font-medium text-zinc-100">{dev.name}</p>
                                  <p className="text-[11px] text-emerald-400 flex items-center gap-1 mt-0.5">
                                    <Volume2 className="w-3 h-3" />
                                    <span>Audio Connected</span>
                                  </p>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right Column: Transcript / Smart Notes / People */}
                <div className="lg:col-span-5 flex flex-col gap-3">
                  <div className="grid grid-cols-3 p-1 rounded-lg border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114]">
                    <button
                      type="button"
                      onClick={() => setActiveTabPanel("transcript")}
                      className={`py-1.5 text-xs font-medium rounded-md transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                        activeTabPanel === "transcript"
                          ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                          : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Transcript</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTabPanel("notes")}
                      className={`py-1.5 text-xs font-medium rounded-md transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                        activeTabPanel === "notes"
                          ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                          : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                      }`}
                    >
                      <ListChecks className="w-3.5 h-3.5" />
                      <span>Live Notes</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTabPanel("participants")}
                      className={`py-1.5 text-xs font-medium rounded-md transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                        activeTabPanel === "participants"
                          ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                          : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span className="font-mono tabular-nums">({participants.length})</span>
                    </button>
                  </div>

                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] flex flex-col flex-1 h-[400px] overflow-hidden">
                    {activeTabPanel === "transcript" && (
                      <>
                        <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800/80 flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                          <span>Click speaker pill to rename inline</span>
                          <span className="font-mono tabular-nums">{transcript.length} lines</span>
                        </div>
                        <div className="flex-1 p-4 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/70">
                          {transcript.length === 0 && !interimCaption ? (
                            <div className="h-full flex flex-col items-center justify-center text-center text-zinc-400 space-y-2 px-4">
                              <Mic className="w-6 h-6" />
                              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                                Ready when you speak
                              </p>
                              <p className="text-[11px] text-zinc-400 dark:text-zinc-500 max-w-xs">
                                Silence is ignored automatically. Transcription begins as soon as voice is detected.
                              </p>
                            </div>
                          ) : (
                            <>
                              {transcript.map((item) => (
                                <div key={item.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <SpeakerPill
                                      speaker={item.speaker}
                                      editable={!item.isSystemNote}
                                      onRename={(oldName, newName, scope) =>
                                        handleRenameLiveSpeaker(item.id, oldName, newName, scope)
                                      }
                                    />
                                    <span className="text-zinc-400 font-mono tabular-nums text-[11px]">
                                      {item.timestamp}
                                    </span>
                                  </div>
                                  <p className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                                    {item.text}
                                  </p>
                                </div>
                              ))}
                              {interimCaption && (
                                <div className="py-3 space-y-1.5 opacity-80">
                                  <div className="flex items-center justify-between gap-2">
                                    <SpeakerPill
                                      speaker={currentUser ? currentUser.username : "You (Host)"}
                                      editable={false}
                                    />
                                    <span className="text-indigo-500 font-mono tabular-nums text-[11px]">
                                      Speaking...
                                    </span>
                                  </div>
                                  <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400 italic">
                                    {interimCaption}
                                  </p>
                                </div>
                              )}
                            </>
                          )}
                          <div ref={transcriptEndRef} />
                        </div>
                        <form
                          onSubmit={handleAddManualUtterance}
                          className="p-2.5 border-t border-zinc-200 dark:border-zinc-800/80 flex gap-2"
                        >
                          <input
                            type="text"
                            value={manualUtterance}
                            onChange={(e) => setManualUtterance(e.target.value)}
                            placeholder="Add note to transcript..."
                            className="flex-1 px-3 py-1.5 text-xs rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                          <button
                            type="submit"
                            className="px-3 py-1.5 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-md text-xs font-medium hover:opacity-90"
                          >
                            Add
                          </button>
                        </form>
                      </>
                    )}

                    {activeTabPanel === "notes" && (
                      <div className="flex-1 p-4 overflow-y-auto space-y-4">
                        <div className="space-y-1.5">
                          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                            Running Summary
                          </p>
                          <p className="text-xs p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 text-zinc-700 dark:text-zinc-300 leading-relaxed">
                            {summaryPreview}
                          </p>
                        </div>

                        <div className="space-y-2">
                          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                            Captured Action Items
                          </p>
                          <ul className="space-y-1.5">
                            {liveActionItems.map((act, idx) => (
                              <li
                                key={idx}
                                className="text-xs flex items-start gap-2 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 text-zinc-700 dark:text-zinc-300"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                                <span>{act}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    )}

                    {activeTabPanel === "participants" && (
                      <div className="flex-1 p-4 overflow-y-auto space-y-3">
                        <div className="flex items-center justify-between border-b pb-2 border-zinc-200 dark:border-zinc-800">
                          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                            Participants
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowAddParticipant(!showAddParticipant)}
                            className="text-indigo-600 dark:text-indigo-400 text-xs font-medium flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add</span>
                          </button>
                        </div>

                        {showAddParticipant && (
                          <form
                            onSubmit={handleAddParticipant}
                            className="space-y-2 p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900"
                          >
                            <input
                              type="text"
                              placeholder="Participant name..."
                              value={newParticipantName}
                              onChange={(e) => setNewParticipantName(e.target.value)}
                              className="w-full text-xs px-2.5 py-1.5 border border-zinc-200 dark:border-zinc-800 rounded-md bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              autoFocus
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setShowAddParticipant(false)}
                                className="px-2 py-1 text-xs text-zinc-500"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                className="px-3 py-1 bg-indigo-600 text-white rounded-md text-xs font-medium"
                              >
                                Add
                              </button>
                            </div>
                          </form>
                        )}

                        <div className="space-y-2">
                          {participants.map((p, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60"
                            >
                              <SpeakerPill speaker={p} editable={false} />
                              <button
                                type="button"
                                onClick={() => handleRemoveParticipant(p)}
                                className="text-zinc-400 hover:text-rose-500 p-1"
                                title="Remove participant"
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

              {/* Bottom Control Bar */}
              <div className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsMicMuted(!isMicMuted)}
                    className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors flex items-center gap-1.5 ${
                      isMicMuted
                        ? "bg-rose-600 border-rose-600 text-white"
                        : "border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    }`}
                  >
                    {isMicMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                    <span>{isMicMuted ? "Unmute" : "Mute"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsPaused(!isPaused)}
                    className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors flex items-center gap-1.5 ${
                      isPaused
                        ? "bg-amber-600 border-amber-600 text-white"
                        : "border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    }`}
                  >
                    {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                    <span>{isPaused ? "Resume" : "Pause"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsVideoOff(!isVideoOff)}
                    className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors flex items-center gap-1.5 ${
                      isVideoOff
                        ? "bg-rose-600 border-rose-600 text-white"
                        : "border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    }`}
                  >
                    {isVideoOff ? <VideoOff className="w-3.5 h-3.5" /> : <VideoIcon className="w-3.5 h-3.5" />}
                    <span className="hidden sm:inline">{isVideoOff ? "Start Video" : "Stop Video"}</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {isSharingTab ? (
                    <button
                      type="button"
                      onClick={stopTabSharing}
                      className="px-3.5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-medium flex items-center gap-1.5"
                    >
                      <StopCircle className="w-3.5 h-3.5" />
                      <span>Stop Share</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={startTabSharing}
                      className="px-3.5 py-2 border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 rounded-lg text-xs font-medium flex items-center gap-1.5"
                    >
                      <Monitor className="w-3.5 h-3.5 text-indigo-500" />
                      <span>Share Tab</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowDeviceModal(true)}
                    className="px-3.5 py-2 border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 rounded-lg text-xs font-medium flex items-center gap-1.5"
                  >
                    <Wifi className="w-3.5 h-3.5 text-indigo-500" />
                    <span className="hidden sm:inline">Connect Devices</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={stopRecording}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-lg text-xs transition-colors flex items-center gap-1.5"
                >
                  <Square className="w-3.5 h-3.5 fill-white" />
                  <span>Leave & Summarize</span>
                </button>
              </div>
            </div>
          )}

          {/* 3. POST-MEETING REVIEW & SUMMARY VIEW */}
          {currentView === "review" && selectedMeeting && (
            <div className="space-y-4 print-container">
              {/* Top Action Bar */}
              <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] flex flex-wrap items-center justify-between gap-3 no-print">
                <button
                  type="button"
                  onClick={() => setCurrentView("dashboard")}
                  className="flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Dashboard</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowShareModal(true);
                      setShareLinkCopied(false);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => exportMarkdown(selectedMeeting)}
                    disabled={isSummarizing}
                    className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {exportStatus === "md" ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>{exportStatus === "md" ? "MD Exported" : "Export MD"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportPdf(selectedMeeting)}
                    disabled={isSummarizing}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {exportStatus === "pdf" ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <FileText className="w-3.5 h-3.5" />
                    )}
                    <span>{exportStatus === "pdf" ? "PDF Exported" : "Export PDF"}</span>
                  </button>
                  {confirmDeleteId === selectedMeeting.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDeleteMeeting(selectedMeeting.id)}
                        className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-medium"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1.5 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-500"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(selectedMeeting.id)}
                      className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-medium flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </div>

              {isSummarizing ? (
                <SummarySkeleton />
              ) : (
                <>
                  {/* Meeting Header Bento */}
                  <div className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                      <span>{selectedMeeting.sentiment} Tone</span>
                      <div className="flex items-center gap-3 font-mono tabular-nums">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          <span>{selectedMeeting.date}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          <span>{selectedMeeting.duration}</span>
                        </span>
                      </div>
                    </div>

                    <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                      {selectedMeeting.title}
                    </h1>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">Speakers:</span>
                      {selectedMeeting.participants.map((p, idx) => (
                        <SpeakerPill
                          key={idx}
                          speaker={p}
                          onRename={(oldName, newName, scope) =>
                            handleRenameReviewSpeaker("header", oldName, newName, scope)
                          }
                        />
                      ))}
                    </div>
                  </div>

                  {/* Executive Summary Bento */}
                  <div className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] space-y-3">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-indigo-500" />
                      <h2 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                        Executive Summary
                      </h2>
                    </div>
                    <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                      {selectedMeeting.summary}
                    </p>
                    {selectedMeeting.keyTopics.length > 0 && (
                      <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800/80 flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="font-medium text-zinc-700 dark:text-zinc-300">Topics:</span>
                        {selectedMeeting.keyTopics.map((topic, idx) => (
                          <React.Fragment key={idx}>
                            {idx > 0 && <span aria-hidden="true">·</span>}
                            <span>{topic}</span>
                          </React.Fragment>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Decisions & Action Items Bento Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] space-y-3">
                      <div className="flex items-center gap-2 border-b border-zinc-100 dark:border-zinc-800/80 pb-3">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                          Key Decisions
                        </h3>
                      </div>
                      <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                        {selectedMeeting.decisions.map((dec, idx) => (
                          <li
                            key={idx}
                            className="py-2.5 first:pt-0 last:pb-0 flex items-start gap-2.5 text-xs text-zinc-700 dark:text-zinc-300"
                          >
                            <span className="font-mono tabular-nums text-zinc-400 shrink-0 mt-0.5">
                              0{idx + 1}.
                            </span>
                            <span className="leading-relaxed">{dec}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] space-y-3">
                      <div className="flex items-center gap-2 border-b border-zinc-100 dark:border-zinc-800/80 pb-3">
                        <ListChecks className="w-4 h-4 text-indigo-500" />
                        <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                          Action Items
                        </h3>
                      </div>
                      <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                        {selectedMeeting.actionItems.map((act) => (
                          <li key={act.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start gap-2.5 text-xs">
                            <input
                              type="checkbox"
                              checked={act.completed}
                              onChange={() => toggleActionItem(selectedMeeting.id, act.id)}
                              className="mt-0.5 h-4 w-4 text-indigo-600 rounded border-zinc-300 dark:border-zinc-700 focus:ring-indigo-500 no-print"
                            />
                            <div className="min-w-0 flex-1">
                              <p
                                className={`font-medium ${
                                  act.completed
                                    ? "line-through text-zinc-400"
                                    : "text-zinc-900 dark:text-zinc-100"
                                }`}
                              >
                                {act.task}
                              </p>
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 flex items-center gap-1.5">
                                <span>@{act.assignee}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">{act.deadline}</span>
                              </p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </>
              )}

              {/* Meeting Q&A */}
              <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] space-y-3 no-print">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-indigo-500" />
                  <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                    Ask About This Meeting
                  </h3>
                </div>
                <form onSubmit={handleAskMeeting} className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Ask a question about the transcript..."
                    value={qaQuestion}
                    onChange={(e) => setQaQuestion(e.target.value)}
                    className="flex-1 text-xs px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="submit"
                    disabled={qaLoading}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 shrink-0"
                  >
                    {qaLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    <span>Ask</span>
                  </button>
                </form>
                {qaAnswer && (
                  <div className="p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                    {qaAnswer}
                  </div>
                )}
              </div>

              {/* Full Transcript with Inline Speaker Renaming */}
              <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] space-y-3">
                <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800/80 pb-3">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                    <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                      Transcript
                    </h3>
                  </div>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                    {selectedMeeting.transcript.length} utterances · Click speaker pill to rename
                  </span>
                </div>

                <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80 max-h-[420px] overflow-y-auto pr-1">
                  {selectedMeeting.transcript.map((t) => (
                    <div key={t.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <SpeakerPill
                          speaker={t.speaker}
                          editable={!t.isSystemNote}
                          onRename={(oldName, newName, scope) =>
                            handleRenameReviewSpeaker(t.id, oldName, newName, scope)
                          }
                        />
                        <span className="text-zinc-400 font-mono tabular-nums text-[11px]">
                          {t.timestamp}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                        {t.text}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 4. MEETINGS ARCHIVE VIEW */}
          {currentView === "history" && (
            <div className="space-y-4">
              <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                    Meetings Archive
                  </h1>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Search transcripts, filter by tone, and review saved meeting notes.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openStartMeetingPopup}
                  className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium flex items-center gap-1.5"
                >
                  <VideoIcon className="w-3.5 h-3.5" />
                  <span>New Meeting</span>
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 w-4 h-4 text-zinc-400" />
                  <input
                    type="text"
                    placeholder="Search meetings by title, speaker, or keyword..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-[#111114] text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="flex items-center gap-1 p-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] overflow-x-auto">
                  {["All", "Productive", "Strategic", "Technical", "Casual"].map((sent) => (
                    <button
                      key={sent}
                      type="button"
                      onClick={() => setFilterSentiment(sent)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        filterSentiment === sent
                          ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                          : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                      }`}
                    >
                      {sent}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredMeetings.length === 0 ? (
                  <div className="col-span-2 p-12 rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] text-center space-y-2">
                    <FileText className="w-8 h-8 text-zinc-400 mx-auto" />
                    <p className="font-medium text-sm text-zinc-700 dark:text-zinc-300">
                      No meetings match your search.
                    </p>
                  </div>
                ) : (
                  filteredMeetings.map((meeting) => (
                    <div
                      key={meeting.id}
                      className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] flex flex-col justify-between gap-4 group"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                          <span>{meeting.sentiment}</span>
                          <span className="font-mono tabular-nums">{meeting.duration}</span>
                        </div>
                        <h3
                          onClick={() => {
                            setSelectedMeeting(meeting);
                            setCurrentView("review");
                          }}
                          className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors cursor-pointer"
                        >
                          {meeting.title}
                        </h3>
                        <p className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                          {meeting.date}
                        </p>
                        <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-2">
                          {meeting.summary}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between">
                        <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                          {meeting.participants.length} speakers
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleExportPdf(meeting)}
                            className="px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 flex items-center gap-1"
                            title="Export full meeting report as PDF"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMeeting(meeting);
                              setCurrentView("review");
                            }}
                            className="px-3 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200"
                          >
                            Open Notes
                          </button>
                          {confirmDeleteId === meeting.id ? (
                            <button
                              type="button"
                              onClick={() => handleDeleteMeeting(meeting.id)}
                              className="px-2.5 py-1.5 rounded-md bg-rose-600 text-white text-xs font-medium"
                            >
                              Confirm
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(meeting.id)}
                              className="p-1.5 text-zinc-400 hover:text-rose-500 transition-colors"
                              title="Delete meeting"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 5. ACTION ITEMS VIEW */}
          {currentView === "tasks" && (
            <div className="space-y-4">
              <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                    Action Items
                  </h1>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Track follow-ups and owner deadlines across all recorded meetings.
                  </p>
                </div>

                <div className="flex items-center gap-1 p-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                  {(["all", "open", "completed"] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setTaskFilter(status)}
                      className={`px-3 py-1 rounded-md text-xs font-medium capitalize transition-colors ${
                        taskFilter === status
                          ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                          : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                      }`}
                    >
                      {status} (
                      <span className="font-mono tabular-nums">
                        {status === "all"
                          ? allActionItems.length
                          : status === "open"
                          ? openTasksCount
                          : completedTasksCount}
                      </span>
                      )
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
                {filteredActionItems.length === 0 ? (
                  <div className="p-12 text-center space-y-2">
                    <CheckCircle2 className="w-7 h-7 text-zinc-400 mx-auto" />
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      No action items match this filter.
                    </p>
                  </div>
                ) : (
                  filteredActionItems.map((act) => (
                    <div
                      key={`${act.meetingId}-${act.id}`}
                      className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-zinc-50 dark:hover:bg-zinc-900/40 transition-colors"
                    >
                      <label className="flex items-start gap-3 cursor-pointer flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={act.completed}
                          onChange={() => toggleActionItem(act.meetingId, act.id)}
                          className="mt-0.5 h-4 w-4 rounded border-zinc-300 dark:border-zinc-700 text-indigo-600 focus:ring-indigo-500"
                        />
                        <div className="min-w-0 space-y-1">
                          <p
                            className={`text-sm font-medium ${
                              act.completed
                                ? "line-through text-zinc-400 dark:text-zinc-500"
                                : "text-zinc-900 dark:text-zinc-100"
                            }`}
                          >
                            {act.task}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                            <span>@{act.assignee}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{act.deadline}</span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{act.meetingTitle}</span>
                          </div>
                        </div>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const m = meetings.find((item) => item.id === act.meetingId);
                          if (m) {
                            setSelectedMeeting(m);
                            setCurrentView("review");
                          }
                        }}
                        className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
                      >
                        Open Note
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 6. CONTACTS DIRECTORY VIEW */}
          {currentView === "contacts" && (
            <div className="space-y-4">
              <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                    Contacts
                  </h1>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    People saved here appear in your quick-connect picker when starting a live meeting.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openStartMeetingPopup}
                  className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium flex items-center gap-1.5"
                >
                  <VideoIcon className="w-3.5 h-3.5" />
                  <span>Start Meeting</span>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <form
                  onSubmit={handleAddContact}
                  className="lg:col-span-4 p-5 rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] space-y-3"
                >
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Add Contact
                  </h2>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Name
                    </label>
                    <input
                      type="text"
                      placeholder="e.g., Samira Kapoor"
                      value={newContactName}
                      onChange={(e) => setNewContactName(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Role
                    </label>
                    <input
                      type="text"
                      placeholder="e.g., Design Lead"
                      value={newContactRole}
                      onChange={(e) => setNewContactRole(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Email
                    </label>
                    <input
                      type="email"
                      placeholder="e.g., samira@company.com"
                      value={newContactEmail}
                      onChange={(e) => setNewContactEmail(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium"
                  >
                    Save Contact
                  </button>
                </form>

                <div className="lg:col-span-8 rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
                  {contacts.map((person) => (
                    <div
                      key={person.id}
                      className="px-5 py-4 flex items-center justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <SpeakerPill speaker={person.name} editable={false} />
                          <span className="text-xs text-zinc-500 dark:text-zinc-400">
                            {person.role}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
                          {person.email}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setLaunchSelectedPeople([person.name]);
                            setLaunchTitle(`1:1 with ${person.name}`);
                            setLaunchError("");
                            setShowStartModal(true);
                          }}
                          className="px-3 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200"
                        >
                          Meet Now
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteContact(person.id)}
                          className="p-1.5 text-zinc-400 hover:text-rose-500 transition-colors"
                          title="Remove contact"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>

        {/* PROPER WEBSITE FOOTER */}
        <footer className="border-t border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#0D0D10] px-4 sm:px-6 py-5 mt-8 no-print">
          <div className="max-w-[1280px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500 dark:text-zinc-400">
            <div className="flex items-center gap-2.5">
              <span className="font-semibold text-zinc-900 dark:text-zinc-100">Vinxa Live</span>
              <span aria-hidden="true">·</span>
              <span>© 2026 Vinxa Live. All rights reserved.</span>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => setCurrentView("dashboard")}
                className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
              >
                Dashboard
              </button>
              <button
                type="button"
                onClick={() => setCurrentView("history")}
                className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
              >
                Meetings
              </button>
              <button
                type="button"
                onClick={() => openSettings("privacy")}
                className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => openSettings("terms")}
                className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
              >
                Terms & Support
              </button>
              <button
                type="button"
                onClick={() => openSettings("user")}
                className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
              >
                Account
              </button>
            </div>
          </div>
        </footer>
      </div>

      {/* ASK YOUR MEETINGS DRAWER */}
      <AskMeetingsDrawer
        isOpen={showAskMeetingsDrawer}
        onClose={() => setShowAskMeetingsDrawer(false)}
        meetings={meetings}
        onOpenMeeting={(meetingId) => {
          const found = meetings.find((m) => m.id === meetingId);
          if (found) {
            setSelectedMeeting(found);
            setCurrentView("review");
            setShowAskMeetingsDrawer(false);
          }
        }}
        onStartMeeting={openStartMeetingPopup}
      />

      {/* FLOATING MOVABLE AI ASSISTANT */}
      <FloatingAssistant
        context={{
          activeView: currentView,
          meetingTitle:
            currentView === "live"
              ? meetingTitle
              : selectedMeeting?.title,
          participants:
            currentView === "live"
              ? participants
              : selectedMeeting?.participants,
          summary:
            currentView === "live"
              ? summaryPreview
              : selectedMeeting?.summary,
          actionItems: selectedMeeting?.actionItems,
          transcript:
            currentView === "live"
              ? transcript
              : selectedMeeting?.transcript
        }}
      />

      {/* START LIVE MEETING POPUP MODAL */}
      {showStartModal && (
        <div className="fixed inset-0 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="rounded-xl max-w-lg w-full p-6 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <VideoIcon className="w-4 h-4 text-indigo-500" />
                <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                  Start Live Meeting
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowStartModal(false)}
                className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {launchError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-300 rounded-lg text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{launchError}</span>
              </div>
            )}

            <form onSubmit={confirmAndStartLiveMeeting} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Meeting Name
                </label>
                <input
                  type="text"
                  value={launchTitle}
                  onChange={(e) => setLaunchTitle(e.target.value)}
                  placeholder="e.g., Weekly Product Review"
                  className="w-full px-3 py-2 text-xs border border-zinc-200 dark:border-zinc-800 rounded-lg bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  autoFocus
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Which person do you want to connect with?
                </label>

                {/* Quick Contact Picker */}
                <div className="flex flex-wrap gap-1.5">
                  {contacts.map((person) => {
                    const selected = launchSelectedPeople.includes(person.name);
                    return (
                      <button
                        key={person.id}
                        type="button"
                        onClick={() => toggleLaunchPerson(person.name)}
                        className={`px-2.5 py-1 rounded-md border text-xs font-medium transition-colors flex items-center gap-1.5 ${
                          selected
                            ? "border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"
                            : "border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700"
                        }`}
                      >
                        {selected && <Check className="w-3 h-3" />}
                        <span>{person.name}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Custom Person Input */}
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={launchCustomPerson}
                    onChange={(e) => setLaunchCustomPerson(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddLaunchPerson(e);
                      }
                    }}
                    placeholder="Or type someone's name to invite..."
                    className="flex-1 px-3 py-1.5 text-xs border border-zinc-200 dark:border-zinc-800 rounded-lg bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddLaunchPerson}
                    className="px-3 py-1.5 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Add
                  </button>
                </div>

                {launchSelectedPeople.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Connecting:</span>
                    {launchSelectedPeople.map((name) => (
                      <span
                        key={name}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-[11px] text-zinc-800 dark:text-zinc-200"
                      >
                        <span>{name}</span>
                        <button
                          type="button"
                          onClick={() => toggleLaunchPerson(name)}
                          className="text-zinc-400 hover:text-rose-500"
                          aria-label={`Remove ${name}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Audio Source
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setLaunchSource("microphone")}
                    className={`p-2.5 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                      launchSource === "microphone"
                        ? "border-indigo-500 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
                        : "border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400"
                    }`}
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>Microphone</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLaunchSource("tab")}
                    className={`p-2.5 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                      launchSource === "tab"
                        ? "border-indigo-500 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
                        : "border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400"
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    <span>Browser Tab</span>
                  </button>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowStartModal(false)}
                  className="flex-1 px-3 py-2 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium flex items-center justify-center gap-1.5"
                >
                  <VideoIcon className="w-3.5 h-3.5" />
                  <span>Start Live Meeting</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WEBSITE & ACCOUNT SETTINGS MODAL (Aligned Column-Wise Options -> Single Open Box) */}
      {showSettingsModal && currentUser && (
        <div className="fixed inset-0 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="rounded-xl max-w-lg w-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] overflow-hidden flex flex-col max-h-[88vh] shadow-2xl">
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Settings className="w-4 h-4 text-indigo-500 shrink-0" />
                <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                  Workspace Settings
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="p-1 rounded-md text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                aria-label="Close settings"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Column-Wise Settings Options */}
            <div className="p-5 overflow-y-auto flex flex-col gap-2.5">
              {/* Option 1: User Info */}
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden bg-zinc-50/50 dark:bg-zinc-900/40">
                <button
                  type="button"
                  onClick={() => setSettingsTab((prev) => (prev === "user" ? null : "user"))}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-zinc-100/70 dark:hover:bg-zinc-800/50 transition-colors"
                  aria-expanded={settingsTab === "user"}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="w-9 h-9 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 flex items-center justify-center text-indigo-500 shrink-0">
                      <User className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 leading-tight">
                        User Info
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                        Profile details, display name, password & sign out
                      </p>
                    </div>
                  </div>
                  {settingsTab === "user" ? (
                    <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                  )}
                </button>

                {settingsTab === "user" && (
                  <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] space-y-4">
                    <div className="px-3.5 py-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 grid grid-cols-[1fr_auto] items-center gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {currentUser.username}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                          {currentUser.email}
                        </p>
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                        Joined {currentUser.createdAt}
                      </span>
                    </div>

                    {settingsError && (
                      <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-300 rounded-lg text-xs flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{settingsError}</span>
                      </div>
                    )}
                    {settingsSuccess && (
                      <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-300 rounded-lg text-xs flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{settingsSuccess}</span>
                      </div>
                    )}

                    <form onSubmit={handleUpdateAccount} className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                            Display Name
                          </label>
                          <input
                            type="text"
                            value={updateUsername}
                            onChange={(e) => setUpdateUsername(e.target.value)}
                            className="w-full h-9 text-xs px-3 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                            Email Address
                          </label>
                          <input
                            type="email"
                            readOnly
                            value={currentUser.email}
                            className="w-full h-9 text-xs px-3 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-zinc-100 dark:bg-zinc-900/60 text-zinc-500 cursor-not-allowed"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                        <div className="space-y-1">
                          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                            Current Password
                          </label>
                          <input
                            type="password"
                            placeholder="Required for changes"
                            value={currentPasswordInput}
                            onChange={(e) => setCurrentPasswordInput(e.target.value)}
                            className="w-full h-9 text-xs px-3 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                            New Password
                          </label>
                          <input
                            type="password"
                            placeholder="Optional (min 6 chars)"
                            value={newPasswordInput}
                            onChange={(e) => setNewPasswordInput(e.target.value)}
                            className="w-full h-9 text-xs px-3 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="h-9 px-3.5 rounded-lg text-xs font-medium border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Sign Out</span>
                        </button>
                        <button
                          type="submit"
                          className="h-9 px-5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium whitespace-nowrap shrink-0"
                        >
                          Save Changes
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </div>

              {/* Option 2: Privacy Policy */}
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden bg-zinc-50/50 dark:bg-zinc-900/40">
                <button
                  type="button"
                  onClick={() => setSettingsTab((prev) => (prev === "privacy" ? null : "privacy"))}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-zinc-100/70 dark:hover:bg-zinc-800/50 transition-colors"
                  aria-expanded={settingsTab === "privacy"}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="w-9 h-9 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 flex items-center justify-center text-indigo-500 shrink-0">
                      <Shield className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 leading-tight">
                        Privacy Policy
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                        Data handling, audio permissions & ownership controls
                      </p>
                    </div>
                  </div>
                  {settingsTab === "privacy" ? (
                    <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                  )}
                </button>

                {settingsTab === "privacy" && (
                  <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] space-y-3 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    <div className="flex items-center gap-2 text-zinc-900 dark:text-zinc-100 font-semibold pb-2 border-b border-zinc-200 dark:border-zinc-800">
                      <Key className="w-4 h-4 text-indigo-500 shrink-0" />
                      <span>Vinxa Live Privacy Policy</span>
                    </div>
                    <div className="space-y-1">
                      <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                        01. Data Collection & Usage
                      </p>
                      <p>
                        Vinxa Live stores only your account profile (display name and email address) and the meeting transcripts, summaries, and action items you explicitly record inside your workspace.
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                        02. Microphone & Screen Capture Permissions
                      </p>
                      <p>
                        Audio and browser tab streams are processed only during active recording sessions when speech is detected. Capture stops immediately when you end or pause the session.
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                        03. Ownership & Deletion Controls
                      </p>
                      <p>
                        You retain full ownership of your meeting transcripts and notes. Any meeting record can be exported as PDF/Markdown or permanently deleted at any time.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Option 3: Preferences */}
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden bg-zinc-50/50 dark:bg-zinc-900/40">
                <button
                  type="button"
                  onClick={() => setSettingsTab((prev) => (prev === "preferences" ? null : "preferences"))}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-zinc-100/70 dark:hover:bg-zinc-800/50 transition-colors"
                  aria-expanded={settingsTab === "preferences"}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="w-9 h-9 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 flex items-center justify-center text-indigo-500 shrink-0">
                      <Sliders className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 leading-tight">
                        Workspace Preferences
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                        Appearance theme, auto-summary & default audio source
                      </p>
                    </div>
                  </div>
                  {settingsTab === "preferences" ? (
                    <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                  )}
                </button>

                {settingsTab === "preferences" && (
                  <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114]">
                    <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
                      <div className="px-3.5 py-3 grid grid-cols-[1fr_auto] items-center gap-4">
                        <div className="min-w-0">
                          <p className="font-medium text-zinc-900 dark:text-zinc-100">Appearance</p>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            Switch light and dark themes
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDarkMode(!darkMode)}
                          className="w-28 h-8 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 font-medium flex items-center justify-center gap-1.5 shrink-0"
                        >
                          {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                          <span>{darkMode ? "Dark" : "Light"}</span>
                        </button>
                      </div>

                      <div className="px-3.5 py-3 grid grid-cols-[1fr_auto] items-center gap-4">
                        <div className="min-w-0">
                          <p className="font-medium text-zinc-900 dark:text-zinc-100">
                            Auto-Summary
                          </p>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            Summarize notes when meeting ends
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAutoSummarize(!autoSummarize)}
                          className={`w-28 h-8 rounded-md border text-xs font-medium flex items-center justify-center shrink-0 ${
                            autoSummarize
                              ? "border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"
                              : "border-zinc-200 dark:border-zinc-800 text-zinc-500"
                          }`}
                        >
                          {autoSummarize ? "Enabled" : "Disabled"}
                        </button>
                      </div>

                      <div className="px-3.5 py-3 grid grid-cols-[1fr_auto] items-center gap-4">
                        <div className="min-w-0">
                          <p className="font-medium text-zinc-900 dark:text-zinc-100">
                            Default Audio
                          </p>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            Capture source for new meetings
                          </p>
                        </div>
                        <select
                          value={defaultCaptureSource}
                          onChange={(e) => setDefaultCaptureSource(e.target.value as "microphone" | "tab")}
                          className="w-28 h-8 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs shrink-0"
                        >
                          <option value="microphone">Microphone</option>
                          <option value="tab">Browser Tab</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Option 4: Terms & Support */}
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden bg-zinc-50/50 dark:bg-zinc-900/40">
                <button
                  type="button"
                  onClick={() => setSettingsTab((prev) => (prev === "terms" ? null : "terms"))}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-zinc-100/70 dark:hover:bg-zinc-800/50 transition-colors"
                  aria-expanded={settingsTab === "terms"}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="w-9 h-9 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 flex items-center justify-center text-indigo-500 shrink-0">
                      <FileCheck className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 leading-tight">
                        Terms & Support
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                        Participant recording consent & website help contact
                      </p>
                    </div>
                  </div>
                  {settingsTab === "terms" ? (
                    <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                  )}
                </button>

                {settingsTab === "terms" && (
                  <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] space-y-3 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    <div className="space-y-1">
                      <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                        Terms of Service
                      </p>
                      <p>
                        By using Vinxa Live, you confirm that you have consent from all meeting participants before recording, capturing, or transcribing sessions.
                      </p>
                    </div>
                    <div className="space-y-1 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                      <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                        Support & Contact
                      </p>
                      <p>
                        Need help with your workspace, account recovery, or meeting exports? Reach our team at support@vinxalive.app.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CONNECT DEVICES MODAL */}
      {showDeviceModal && (
        <div className="fixed inset-0 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="rounded-xl max-w-md w-full p-6 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wifi className="w-4 h-4 text-indigo-500" />
                <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                  Connect Devices
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowDeviceModal(false)}
                className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConnectDevice} className="flex gap-2">
              <input
                type="text"
                placeholder="e.g., Sarah's Laptop"
                value={newDeviceCode}
                onChange={(e) => setNewDeviceCode(e.target.value)}
                className="flex-1 text-xs px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                autoFocus
              />
              <button
                type="submit"
                className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium shrink-0"
              >
                Pair
              </button>
            </form>

            <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 space-y-2">
              <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Room Pairing Link
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={`${window.location.origin}/room/vinxa-live`}
                  className="w-full text-[11px] px-2.5 py-1.5 border border-zinc-200 dark:border-zinc-800 rounded-md font-mono bg-white dark:bg-zinc-950 text-zinc-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(`${window.location.origin}/room/vinxa-live`);
                    setPairLinkCopied(true);
                    setTimeout(() => setPairLinkCopied(false), 2000);
                  }}
                  className="px-3 py-1.5 bg-indigo-600 text-white rounded-md text-xs font-medium shrink-0"
                >
                  {pairLinkCopied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SHAREABLE READ-ONLY LINK MODAL */}
      {showShareModal && selectedMeeting && (
        <div className="fixed inset-0 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="rounded-xl max-w-md w-full p-6 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Share2 className="w-4 h-4 text-indigo-500" />
                <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                  Share Read-Only Link
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Anyone with this link can view the summary, decisions, and transcript.
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={`${window.location.origin}/meeting/${selectedMeeting.id}`}
                className="w-full text-xs px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg font-mono bg-zinc-50 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300"
              />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(`${window.location.origin}/meeting/${selectedMeeting.id}`);
                  setShareLinkCopied(true);
                }}
                className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 shrink-0"
              >
                {shareLinkCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{shareLinkCopied ? "Copied" : "Copy"}</span>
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
