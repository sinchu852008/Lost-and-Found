import { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  onSnapshot,
} from 'firebase/firestore';
import {
  Search,
  MapPin,
  Bell,
  Moon,
  Sun,
  Menu,
  X,
  PlusCircle,
  LayoutDashboard,
  ShieldCheck,
  FileImage,
  FolderSync,
  HelpCircle,
  User as UserIcon,
  LogOut,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  Clock,
  SlidersHorizontal,
  Grid2X2,
  Map as MapIcon,
} from 'lucide-react';
import {
  auth,
  db,
  initAuth,
  googleSignIn,
  logout,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import { uploadFileToDrive } from './lib/workspace';
import {
  ADMIN_EMAIL,
  CAMPUS_ZONES,
  DEFAULT_CATEGORIES,
  DEPARTMENTS,
  GENERATED_IMAGES,
} from './constants';
import {
  AppPage,
  ItemReport,
  ClaimRequest,
  ItemMatch,
  AppNotification,
  UserProfile,
  CategoryDoc,
  ItemFlag,
} from './types';
import { ItemCard } from './components/ItemCard';
import { CampusMap } from './components/CampusMap';
import { ReportItemForm, ReportFormValues } from './components/ReportItemForm';
import { ItemDetailView } from './components/ItemDetailView';
import { PosterStudio } from './components/PosterStudio';
import { WorkspaceHub } from './components/WorkspaceHub';
import { AdminPanel } from './components/AdminPanel';
import { ConfirmModal } from './components/ConfirmModal';

function GoogleSignInButton({ onClick, busy }: { onClick: () => void; busy: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={busy} className="gsi-material-button">
      <div className="gsi-material-button-state" />
      <div className="gsi-material-button-content-wrapper">
        <div className="gsi-material-button-icon">
          <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: 'block' }}>
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
          </svg>
        </div>
        <span className="gsi-material-button-contents">
          {busy ? 'Signing in…' : 'Sign in with Google'}
        </span>
      </div>
    </button>
  );
}

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('campusfind-theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('campusfind-theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  // Navigation & UI state
  const [page, setPage] = useState<AppPage>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [selectedItem, setSelectedItem] = useState<ItemReport | null>(null);
  const [posterItem, setPosterItem] = useState<ItemReport | null>(null);

  // Auth & profile state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  // Profile form state
  const [profName, setProfName] = useState('');
  const [profCollegeId, setProfCollegeId] = useState('');
  const [profDept, setProfDept] = useState(DEPARTMENTS[0]);
  const [profRole, setProfRole] = useState<'student' | 'faculty'>('student');
  const [profPhone, setProfPhone] = useState('');
  const [profSaving, setProfSaving] = useState(false);

  // Firestore data
  const [items, setItems] = useState<ItemReport[]>([]);
  const [itemsLoading, setItemsLoading] = useState(true);
  const [categories, setCategories] = useState<CategoryDoc[]>([]);
  const [claims, setClaims] = useState<ClaimRequest[]>([]);
  const [matches, setMatches] = useState<ItemMatch[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [flags, setFlags] = useState<ItemFlag[]>([]);

  // Browse filters & smart search
  const [searchQuery, setSearchQuery] = useState('');
  const [smartKeywords, setSmartKeywords] = useState<string[]>([]);
  const [smartSummary, setSmartSummary] = useState('');
  const [smartSearching, setSmartSearching] = useState(false);
  const [filterType, setFilterType] = useState<'All' | 'Lost' | 'Found'>('All');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterLocation, setFilterLocation] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [browseView, setBrowseView] = useState<'grid' | 'map'>('grid');

  // Drive save confirmation
  const [driveSaveConfirm, setDriveSaveConfirm] = useState<{ fileName: string; svgText: string } | null>(null);

  const notify = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    window.setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 4000);
  }, []);

  const isAdmin = useMemo(() => {
    if (!user) return false;
    return (
      (user.emailVerified && user.email === ADMIN_EMAIL) ||
      profile?.role === 'admin'
    );
  }, [user, profile]);

  const isFaculty = useMemo(() => profile?.role === 'faculty', [profile]);

  const categoryNames = useMemo(() => {
    const dynamic = categories.map((c) => c.name);
    return dynamic.length > 0 ? dynamic : DEFAULT_CATEGORIES;
  }, [categories]);

  // Listen to auth changes
  useEffect(() => {
    return initAuth((nextUser, nextToken) => {
      setUser(nextUser);
      setAccessToken(nextToken);
      setAuthReady(true);
    });
  }, []);

  // Load public catalog items & categories
  const loadPublicData = useCallback(async () => {
    setItemsLoading(true);
    try {
      const itemsQ = query(collection(db, 'items'), orderBy('createdAt', 'desc'), limit(60));
      const snap = await getDocs(itemsQ);
      setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() } as ItemReport)));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'items');
    } finally {
      setItemsLoading(false);
    }

    try {
      const catSnap = await getDocs(query(collection(db, 'categories'), limit(40)));
      setCategories(catSnap.docs.map((d) => ({ id: d.id, ...d.data() } as CategoryDoc)));
    } catch {
      // Fall back to default categories if empty
    }
  }, []);

  useEffect(() => {
    loadPublicData();
  }, [loadPublicData]);

  // Load or initialize signed-in user profile + private scoped data
  useEffect(() => {
    if (!authReady || !user) {
      setProfile(null);
      setClaims([]);
      setMatches([]);
      setNotifications([]);
      setAllUsers([]);
      setFlags([]);
      return;
    }

    const uid = user.uid;
    let active = true;

    const loadUserContext = async () => {
      const profileRef = doc(db, 'users', uid);
      try {
        const profSnap = await getDoc(profileRef);
        if (profSnap.exists()) {
          const data = profSnap.data() as UserProfile;
          if (active) {
            setProfile(data);
            setProfName(data.displayName || user.displayName || '');
            setProfCollegeId(data.collegeId || '');
            setProfDept(data.department || DEPARTMENTS[0]);
            if (data.role === 'faculty' || data.role === 'student') setProfRole(data.role);
          }
        } else if (user.emailVerified) {
          const defaultRole = user.email === ADMIN_EMAIL ? 'admin' : 'student';
          const newProfile: UserProfile = {
            uid,
            displayName: (user.displayName || user.email?.split('@')[0] || 'Campus Member').slice(0, 100),
            collegeId: '',
            department: DEPARTMENTS[0],
            role: defaultRole,
            photoUrl: (user.photoURL || '').slice(0, 512),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(profileRef, newProfile);
          if (user.email) {
            await setDoc(doc(db, 'users', uid, 'private', 'contact'), {
              email: user.email,
              phone: '',
              preferredContact: 'email',
              updatedAt: serverTimestamp(),
            });
          }
          if (active) {
            setProfile(newProfile);
            setProfName(newProfile.displayName);
          }
        }
      } catch (err) {
        console.warn('Profile sync warning:', err);
      }

      try {
        const contactSnap = await getDoc(doc(db, 'users', uid, 'private', 'contact'));
        if (contactSnap.exists() && active) {
          setProfPhone(contactSnap.data().phone || '');
        }
      } catch {
        // Ignore missing contact doc
      }
    };

    loadUserContext();

    // Real-time notifications (strictly scoped to current user)
    const notifQ = query(
      collection(db, 'notifications'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const unsubNotifs = onSnapshot(
      notifQ,
      (snap) => {
        setNotifications(snap.docs.map((d) => ({ id: d.id, ...d.data() } as AppNotification)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    return () => {
      active = false;
      unsubNotifs();
    };
  }, [authReady, user]);

  // Load user-scoped claims & matches (or full admin/faculty views)
  const loadScopedRecords = useCallback(async () => {
    if (!user) return;
    const uid = user.uid;
    try {
      if (isAdmin || isFaculty) {
        const cSnap = await getDocs(query(collection(db, 'claims'), orderBy('createdAt', 'desc'), limit(60)));
        setClaims(cSnap.docs.map((d) => ({ id: d.id, ...d.data() } as ClaimRequest)));

        const mSnap = await getDocs(query(collection(db, 'matches'), orderBy('createdAt', 'desc'), limit(60)));
        setMatches(mSnap.docs.map((d) => ({ id: d.id, ...d.data() } as ItemMatch)));
      } else {
        const [asClaimant, asOwner] = await Promise.all([
          getDocs(query(collection(db, 'claims'), where('claimantId', '==', uid), limit(30))),
          getDocs(query(collection(db, 'claims'), where('itemOwnerId', '==', uid), limit(30))),
        ]);
        const cMap = new Map<string, ClaimRequest>();
        [...asClaimant.docs, ...asOwner.docs].forEach((d) =>
          cMap.set(d.id, { id: d.id, ...d.data() } as ClaimRequest)
        );
        setClaims(Array.from(cMap.values()));

        const [lostMatches, foundMatches] = await Promise.all([
          getDocs(query(collection(db, 'matches'), where('lostOwnerId', '==', uid), limit(30))),
          getDocs(query(collection(db, 'matches'), where('foundOwnerId', '==', uid), limit(30))),
        ]);
        const mMap = new Map<string, ItemMatch>();
        [...lostMatches.docs, ...foundMatches.docs].forEach((d) =>
          mMap.set(d.id, { id: d.id, ...d.data() } as ItemMatch)
        );
        setMatches(Array.from(mMap.values()));
      }

      if (isAdmin) {
        const uSnap = await getDocs(query(collection(db, 'users'), limit(100)));
        setAllUsers(uSnap.docs.map((d) => d.data() as UserProfile));
        const fSnap = await getDocs(query(collection(db, 'flags'), orderBy('createdAt', 'desc'), limit(50)));
        setFlags(fSnap.docs.map((d) => ({ id: d.id, ...d.data() } as ItemFlag)));
      }
    } catch (error) {
      console.warn('Scoped query skipped or pending permissions:', error);
    }
  }, [user, isAdmin, isFaculty]);

  useEffect(() => {
    if (authReady && user) {
      loadScopedRecords();
    }
  }, [authReady, user, loadScopedRecords]);

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      const res = await googleSignIn();
      setUser(res.user);
      setAccessToken(res.accessToken);
      notify(`Signed in as ${res.user.displayName || res.user.email}.`);
      if (page === 'home') setPage('dashboard');
    } catch (err: any) {
      notify(err?.message || 'Sign-in was cancelled.', 'error');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    setUser(null);
    setAccessToken(null);
    setPage('home');
    notify('Signed out safely.');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setProfSaving(true);
    try {
      const nextRole = isAdmin ? 'admin' : profRole;
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: profName.trim().slice(0, 100) || 'Campus Member',
        collegeId: profCollegeId.trim().slice(0, 40),
        department: profDept.slice(0, 80),
        role: isAdmin ? 'admin' : profile?.role || 'student',
        updatedAt: serverTimestamp(),
      });
      if (user.email) {
        await setDoc(
          doc(db, 'users', user.uid, 'private', 'contact'),
          {
            email: user.email,
            phone: profPhone.trim().slice(0, 40),
            preferredContact: 'email',
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
      setProfile((prev) =>
        prev
          ? { ...prev, displayName: profName.trim(), collegeId: profCollegeId.trim(), department: profDept, role: nextRole }
          : prev
      );
      notify('Campus profile updated.');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
    } finally {
      setProfSaving(false);
    }
  };

  // Report Lost / Found Item + automated Smart Matching
  const handleCreateItem = async (values: ReportFormValues) => {
    if (!user) {
      notify('Please sign in to submit a report.', 'error');
      return;
    }
    const payload = {
      ownerId: user.uid,
      ownerName: (profile?.displayName || user.displayName || 'Campus Member').slice(0, 100),
      itemName: values.itemName,
      category: values.category,
      description: values.description,
      itemType: values.itemType,
      location: values.location,
      incidentDate: values.incidentDate,
      incidentTime: values.incidentTime || '',
      condition: values.condition || 'Good',
      color: values.color || '',
      distinguishingFeatures: values.distinguishingFeatures || '',
      imageUrl: values.imageUrl || '',
      status: 'Open' as const,
      qrCodeValue: `CAMPUSFIND:${Date.now()}`,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      const createdRef = await addDoc(collection(db, 'items'), payload);
      const createdItem: ItemReport = {
        id: createdRef.id,
        ...payload,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      setItems((prev) => [createdItem, ...prev]);
      notify(`${values.itemType} item reported. Checking for smart matches…`);

      // Run Smart Matching against existing opposite-type reports
      const oppositeCandidates = items.filter((i) => i.itemType !== values.itemType && i.status !== 'Recovered');
      if (oppositeCandidates.length > 0) {
        try {
          const res = await fetch('/api/ai/match', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              sourceItem: createdItem,
              candidates: oppositeCandidates,
              useAi: true,
            }),
          });
          if (res.ok) {
            const matchRes = await res.json();
            const strongMatches = (matchRes.matches || []).filter((m: any) => m.matchScore >= 45).slice(0, 3);
            for (const m of strongMatches) {
              const cand = oppositeCandidates.find((c) => c.id === m.candidateId);
              if (!cand) continue;
              const lostItem = values.itemType === 'Lost' ? createdItem : cand;
              const foundItem = values.itemType === 'Found' ? createdItem : cand;
              await addDoc(collection(db, 'matches'), {
                lostItemId: lostItem.id,
                foundItemId: foundItem.id,
                lostOwnerId: lostItem.ownerId,
                foundOwnerId: foundItem.ownerId,
                lostItemName: lostItem.itemName,
                foundItemName: foundItem.itemName,
                foundLocation: foundItem.location,
                foundDate: foundItem.incidentDate,
                foundImageUrl: foundItem.imageUrl || '',
                matchScore: Math.round(m.matchScore),
                matchReason: String(m.matchReason || '').slice(0, 400),
                status: 'Suggested',
                createdAt: serverTimestamp(),
              });
              // Notify owner of the matched lost item
              await addDoc(collection(db, 'notifications'), {
                userId: lostItem.ownerId,
                title: `Possible ${Math.round(m.matchScore)}% Match Found`,
                message: `"${foundItem.itemName}" found at ${foundItem.location} may match your lost "${lostItem.itemName}".`,
                type: 'match',
                relatedItemId: foundItem.id,
                isRead: false,
                createdAt: serverTimestamp(),
              });
            }
            if (strongMatches.length > 0) {
              notify(`Found ${strongMatches.length} potential match(es)! Check your Dashboard.`);
              loadScopedRecords();
            }
          }
        } catch {
          // Non-fatal if matcher fails
        }
      }

      setSelectedItem(createdItem);
      setPage('item-detail');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'items');
    }
  };

  // Submit Claim
  const handleSubmitClaim = async (
    proof: string,
    details: string,
    decisionScore?: number,
    decisionSummary?: string
  ) => {
    if (!user || !selectedItem) return;
    try {
      await addDoc(collection(db, 'claims'), {
        itemId: selectedItem.id,
        itemName: selectedItem.itemName,
        itemOwnerId: selectedItem.ownerId,
        claimantId: user.uid,
        claimantName: (profile?.displayName || user.displayName || 'Campus Member').slice(0, 100),
        claimantEmail: (user.email || '').slice(0, 160),
        proofDescription: proof.slice(0, 1500),
        identificationDetails: details.slice(0, 800),
        status: 'Pending',
        adminRemarks: '',
        ...(typeof decisionScore === 'number' ? { decisionScore } : {}),
        ...(decisionSummary ? { decisionSummary: decisionSummary.slice(0, 300) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'items', selectedItem.id), {
        status: 'Claim Pending',
        updatedAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'notifications'), {
        userId: selectedItem.ownerId,
        title: 'New Ownership Claim Submitted',
        message: `${profile?.displayName || 'A campus member'} submitted a claim for "${selectedItem.itemName}".`,
        type: 'claim',
        relatedItemId: selectedItem.id,
        isRead: false,
        createdAt: serverTimestamp(),
      });
      setItems((prev) =>
        prev.map((i) => (i.id === selectedItem.id ? { ...i, status: 'Claim Pending' } : i))
      );
      setSelectedItem((prev) => (prev ? { ...prev, status: 'Claim Pending' } : prev));
      await loadScopedRecords();
      notify('Claim submitted for verification.');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'claims');
    }
  };

  // Flag suspicious item
  const handleFlagItem = async (reason: string) => {
    if (!user || !selectedItem) return;
    try {
      await addDoc(collection(db, 'flags'), {
        itemId: selectedItem.id,
        itemName: selectedItem.itemName,
        reporterId: user.uid,
        reason: reason.slice(0, 500),
        status: 'Open',
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'items', selectedItem.id), {
        status: 'Flagged',
        updatedAt: serverTimestamp(),
      });
      notify('Report flagged for admin review.');
      loadPublicData();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'flags');
    }
  };

  // Admin / Faculty claim actions
  const handleApproveClaim = async (claim: ClaimRequest, remarks: string) => {
    try {
      await updateDoc(doc(db, 'claims', claim.id), {
        status: 'Approved',
        adminRemarks: remarks.slice(0, 600),
        updatedAt: serverTimestamp(),
      });
      if (isAdmin) {
        await updateDoc(doc(db, 'items', claim.itemId), {
          status: 'Recovered',
          updatedAt: serverTimestamp(),
        });
      }
      await addDoc(collection(db, 'notifications'), {
        userId: claim.claimantId,
        title: 'Claim Approved',
        message: `Your claim for "${claim.itemName}" was approved. ${remarks}`,
        type: 'status',
        relatedItemId: claim.itemId,
        isRead: false,
        createdAt: serverTimestamp(),
      });
      await Promise.all([loadPublicData(), loadScopedRecords()]);
      notify('Claim approved and claimant notified.');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `claims/${claim.id}`);
    }
  };

  const handleRejectClaim = async (claim: ClaimRequest, remarks: string) => {
    try {
      await updateDoc(doc(db, 'claims', claim.id), {
        status: 'Rejected',
        adminRemarks: remarks.slice(0, 600),
        updatedAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'notifications'), {
        userId: claim.claimantId,
        title: 'Claim Rejected',
        message: `Your claim for "${claim.itemName}" was not approved. ${remarks}`,
        type: 'status',
        relatedItemId: claim.itemId,
        isRead: false,
        createdAt: serverTimestamp(),
      });
      await loadScopedRecords();
      notify('Claim rejected.');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `claims/${claim.id}`);
    }
  };

  const handleMarkRecovered = async (item: ItemReport) => {
    try {
      await updateDoc(doc(db, 'items', item.id), {
        status: 'Recovered',
        updatedAt: serverTimestamp(),
      });
      await loadPublicData();
      notify(`"${item.itemName}" marked as Recovered.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `items/${item.id}`);
    }
  };

  const handleDeleteItem = async (item: ItemReport) => {
    try {
      await deleteDoc(doc(db, 'items', item.id));
      setItems((prev) => prev.filter((i) => i.id !== item.id));
      notify('Report removed.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `items/${item.id}`);
    }
  };

  const handleAddCategory = async (name: string, description: string) => {
    try {
      await addDoc(collection(db, 'categories'), {
        name: name.slice(0, 50),
        description: description.slice(0, 200),
        createdAt: serverTimestamp(),
      });
      await loadPublicData();
      notify(`Category "${name}" added.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'categories');
    }
  };

  const handleDeleteCategory = async (cat: CategoryDoc) => {
    try {
      await deleteDoc(doc(db, 'categories', cat.id));
      setCategories((prev) => prev.filter((c) => c.id !== cat.id));
      notify(`Removed category "${cat.name}".`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `categories/${cat.id}`);
    }
  };

  const handleResolveFlag = async (flag: ItemFlag) => {
    try {
      await updateDoc(doc(db, 'flags', flag.id), { status: 'Resolved' });
      setFlags((prev) => prev.map((f) => (f.id === flag.id ? { ...f, status: 'Resolved' } : f)));
      notify('Flag resolved.');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `flags/${flag.id}`);
    }
  };

  // One-time admin-triggered Campus Sample Data seed (<= 6 items, sentinel doc guarded)
  const handleSeedDemoData = async () => {
    if (!user || !isAdmin) return;
    try {
      const sentinelRef = doc(db, 'system', 'seed_state');
      const sentinel = await getDoc(sentinelRef);
      if (sentinel.exists() && sentinel.data()?.seeded) {
        notify('Sample data was already loaded earlier.');
        return;
      }

      const today = new Date();
      const daysAgo = (d: number) => {
        const dt = new Date(today.getTime() - d * 86400000);
        return dt.toISOString().slice(0, 10);
      };

      const sampleItems = [
        {
          itemName: 'Matte Black Leather Wallet',
          category: 'Wallets & Bags',
          description: 'Slim bifold leather wallet found under a reading table on the 2nd floor quiet zone. Turned in securely at the front desk.',
          itemType: 'Found',
          location: 'Central Library',
          incidentDate: daysAgo(1),
          color: 'Black',
          condition: 'Good',
          distinguishingFeatures: 'Subtle diagonal stitch near inner card pocket',
          imageUrl: GENERATED_IMAGES.wallet,
          status: 'Open',
        },
        {
          itemName: 'Black Leather Bifold Wallet',
          category: 'Wallets & Bags',
          description: 'Lost my black wallet yesterday afternoon after studying near the library shelves.',
          itemType: 'Lost',
          location: 'Central Library',
          incidentDate: daysAgo(1),
          color: 'Black',
          condition: 'Good',
          distinguishingFeatures: 'Holds transit pass and bookstore stamp card',
          imageUrl: '',
          status: 'Open',
        },
        {
          itemName: 'White Wireless Earbuds Case',
          category: 'Electronics',
          description: 'Compact white earbuds charging case with a navy metal carabiner clip left beside the cafe patio benches.',
          itemType: 'Found',
          location: 'Student Cafeteria',
          incidentDate: daysAgo(2),
          color: 'White',
          condition: 'Good',
          distinguishingFeatures: 'Navy aluminum carabiner attached',
          imageUrl: GENERATED_IMAGES.earbuds,
          status: 'Open',
        },
        {
          itemName: 'Slate Blue Canvas Backpack',
          category: 'Wallets & Bags',
          description: 'Canvas laptop backpack with matching small zipper pouch left near Room A-204 after algorithms lecture.',
          itemType: 'Lost',
          location: 'Engineering Block A',
          incidentDate: daysAgo(3),
          color: 'Blue',
          condition: 'Good',
          distinguishingFeatures: 'Two leather buckle straps and detachable pouch',
          imageUrl: GENERATED_IMAGES.backpack,
          status: 'Open',
        },
        {
          itemName: 'Scientific Calculator & Two Keys',
          category: 'Keys',
          description: 'Dark charcoal graphing calculator together with a brushed steel keyring holding two brass/silver keys.',
          itemType: 'Found',
          location: 'Science & Research Wing',
          incidentDate: daysAgo(4),
          color: 'Black',
          condition: 'Good',
          distinguishingFeatures: 'Solar strip above display, two keys on ring',
          imageUrl: GENERATED_IMAGES.calculator,
          status: 'Recovered',
        },
        {
          itemName: 'Engineering Mechanics Notebook',
          category: 'Books & Notes',
          description: 'Hardcover spiral notebook with handwritten midterm diagrams left near the Main Quad steps.',
          itemType: 'Found',
          location: 'Main Courtyard & Quad',
          incidentDate: daysAgo(5),
          color: 'Navy',
          condition: 'Fair',
          distinguishingFeatures: 'Blue sticky tabs on chapters 3 and 5',
          imageUrl: '',
          status: 'Recovered',
        },
      ];

      for (const s of sampleItems) {
        await addDoc(collection(db, 'items'), {
          ownerId: user.uid,
          ownerName: profile?.displayName || 'Campus Admin',
          ...s,
          incidentTime: '14:00',
          qrCodeValue: `CAMPUSFIND:SAMPLE:${s.itemName.slice(0, 10)}`,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (categories.length === 0) {
        for (const catName of DEFAULT_CATEGORIES) {
          await addDoc(collection(db, 'categories'), {
            name: catName,
            description: `Campus ${catName.toLowerCase()} reports`,
            createdAt: serverTimestamp(),
          });
        }
      }

      await setDoc(sentinelRef, {
        seeded: true,
        seededAt: serverTimestamp(),
        updatedBy: user.uid,
      });

      await loadPublicData();
      notify('Campus sample data loaded.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'items');
    }
  };

  // Smart natural-language search (gemini-3.5-flash-lite)
  const handleSmartSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      setSmartKeywords([]);
      setSmartSummary('');
      return;
    }
    setSmartSearching(true);
    try {
      const res = await fetch('/api/ai/smart-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: q,
          categories: categoryNames,
          locations: CAMPUS_ZONES.map((z) => z.name),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Smart search failed.');
      if (data.targetType && data.targetType !== 'All') setFilterType(data.targetType);
      if (data.category && categoryNames.includes(data.category)) setFilterCategory(data.category);
      if (data.location) setFilterLocation(data.location);
      setSmartKeywords(Array.isArray(data.keywords) ? data.keywords : []);
      setSmartSummary(data.summary || '');
    } catch {
      // Fallback gracefully to direct keyword filtering
      setSmartKeywords(q.toLowerCase().split(/\s+/).filter((w) => w.length > 2));
      setSmartSummary('');
    } finally {
      setSmartSearching(false);
    }
  };

  const resetFilters = () => {
    setSearchQuery('');
    setSmartKeywords([]);
    setSmartSummary('');
    setFilterType('All');
    setFilterCategory('');
    setFilterLocation('');
    setFilterDate('');
  };

  const filteredItems = useMemo(() => {
    const qLower = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (filterType !== 'All' && item.itemType !== filterType) return false;
      if (filterCategory && item.category !== filterCategory) return false;
      if (filterLocation && item.location !== filterLocation) return false;
      if (filterDate && item.incidentDate < filterDate) return false;
      if (smartKeywords.length > 0) {
        const hay = `${item.itemName} ${item.category} ${item.description} ${item.location} ${item.color || ''} ${item.distinguishingFeatures || ''}`.toLowerCase();
        return smartKeywords.some((kw) => hay.includes(kw.toLowerCase()));
      }
      if (qLower) {
        const hay = `${item.itemName} ${item.category} ${item.description} ${item.location} ${item.color || ''}`.toLowerCase();
        return hay.includes(qLower);
      }
      return true;
    });
  }, [items, filterType, filterCategory, filterLocation, filterDate, searchQuery, smartKeywords]);

  const liveStats = useMemo(() => {
    const total = items.length;
    const recovered = items.filter((i) => i.status === 'Recovered').length;
    const active = items.filter((i) => i.status !== 'Recovered').length;
    const lostByMe = user ? items.filter((i) => i.ownerId === user.uid && i.itemType === 'Lost').length : 0;
    const foundByMe = user ? items.filter((i) => i.ownerId === user.uid && i.itemType === 'Found').length : 0;
    const pendingClaims = claims.filter((c) => c.status === 'Pending').length;
    const unreadNotifs = notifications.filter((n) => !n.isRead).length;
    return { total, recovered, active, lostByMe, foundByMe, pendingClaims, unreadNotifs };
  }, [items, user, claims, notifications]);

  const markNotifRead = async (n: AppNotification) => {
    if (n.isRead) return;
    try {
      await updateDoc(doc(db, 'notifications', n.id), { isRead: true });
    } catch {
      // ignore
    }
  };

  const navigate = (nextPage: AppPage) => {
    setPage(nextPage);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openItemDetail = (item: ItemReport) => {
    setSelectedItem(item);
    navigate('item-detail');
  };

  const sidebarLinks: Array<{ id: AppPage; label: string; icon: any; show: boolean }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, show: !!user },
    { id: 'browse', label: 'Browse Items', icon: Search, show: true },
    { id: 'report-lost', label: 'Report Lost', icon: PlusCircle, show: !!user },
    { id: 'report-found', label: 'Report Found', icon: CheckCircle2, show: !!user },
    { id: 'claims', label: 'Claims', icon: ShieldCheck, show: !!user },
    { id: 'poster', label: 'Poster Studio', icon: FileImage, show: true },
    { id: 'workspace', label: 'Workspace Hub', icon: FolderSync, show: !!user },
    { id: 'admin', label: isAdmin ? 'Admin Console' : 'Verification', icon: SlidersHorizontal, show: isAdmin || isFaculty },
    { id: 'profile', label: 'Profile', icon: UserIcon, show: !!user },
    { id: 'help', label: 'Help & Desk', icon: HelpCircle, show: true },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Bar Contract: 3 clean zones on public/home, compact bar on workspace */}
      <header className="sticky top-0 z-40 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-8">
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <button
            type="button"
            onClick={() => navigate('home')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            CampusFind
          </button>
        </div>

        {/* Center 4-5 concise single-line links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
          <button type="button" onClick={() => navigate('browse')} className={`whitespace-nowrap shrink-0 hover:text-slate-900 dark:hover:text-white transition-colors ${page === 'browse' ? 'text-blue-600 dark:text-blue-400' : ''}`}>
            Browse
          </button>
          <button type="button" onClick={() => navigate('poster')} className={`whitespace-nowrap shrink-0 hover:text-slate-900 dark:hover:text-white transition-colors ${page === 'poster' ? 'text-blue-600 dark:text-blue-400' : ''}`}>
            Posters
          </button>
          <button type="button" onClick={() => navigate('help')} className={`whitespace-nowrap shrink-0 hover:text-slate-900 dark:hover:text-white transition-colors ${page === 'help' ? 'text-blue-600 dark:text-blue-400' : ''}`}>
            Help Desk
          </button>
          {user && (
            <button type="button" onClick={() => navigate('dashboard')} className={`whitespace-nowrap shrink-0 hover:text-slate-900 dark:hover:text-white transition-colors ${page === 'dashboard' ? 'text-blue-600 dark:text-blue-400' : ''}`}>
              Dashboard
            </button>
          )}
        </nav>

        {/* Right single primary action zone + quiet icon toggles */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          {user ? (
            <button
              type="button"
              onClick={() => navigate('report-lost')}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap shrink-0 transition-colors"
            >
              Report Item
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              disabled={signingIn}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap shrink-0 transition-colors disabled:opacity-60"
            >
              {signingIn ? 'Signing in…' : 'Sign In'}
            </button>
          )}
        </div>
      </header>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-30 lg:hidden bg-slate-950/40 pt-16" onClick={() => setMobileMenuOpen(false)}>
          <aside
            className="w-64 h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 p-4 space-y-1 overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarLinks
              .filter((l) => l.show)
              .map((link) => {
                const Icon = link.icon;
                return (
                  <button
                    key={link.id}
                    type="button"
                    onClick={() => navigate(link.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      page === link.id
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {link.label}
                  </button>
                );
              })}
            {user && (
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 mt-4"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            )}
          </aside>
        </div>
      )}

      {/* Main layout: Full-width editorial on Home, Sidebar workspace on internal pages */}
      <div className="flex-1 flex">
        {page !== 'home' && (
          <aside className="hidden lg:flex flex-col w-60 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 gap-1 sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto">
            {sidebarLinks
              .filter((l) => l.show)
              .map((link) => {
                const Icon = link.icon;
                return (
                  <button
                    key={link.id}
                    type="button"
                    onClick={() => navigate(link.id)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                      page === link.id
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" />
                      {link.label}
                    </span>
                    {link.id === 'dashboard' && liveStats.unreadNotifs > 0 && (
                      <span className="font-mono tabular-nums text-xs text-violet-700 dark:text-violet-400">
                        {liveStats.unreadNotifs}
                      </span>
                    )}
                  </button>
                );
              })}

            {user && (
              <div className="mt-auto pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="px-2">
                  <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                    {profile?.displayName || user.displayName}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize truncate">
                    {isAdmin ? 'Admin' : profile?.role || 'student'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            )}
          </aside>
        )}

        <main className="flex-1 min-w-0">
          {/* Toast feedback */}
          {toast && (
            <div
              role="status"
              className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl border text-sm font-medium shadow-lg flex items-center gap-2 max-w-sm ${
                toast.type === 'error'
                  ? 'bg-red-50 dark:bg-red-950 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
                  : 'bg-slate-900 dark:bg-white border-slate-800 dark:border-slate-200 text-white dark:text-slate-900'
              }`}
            >
              <span>{toast.message}</span>
            </div>
          )}

          {/* HOME PAGE */}
          {page === 'home' && (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-16">
              {/* Hero split */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                  <p className="text-sm font-medium text-blue-600 dark:text-blue-400">
                    Centralized College Recovery Desk
                  </p>
                  <h1
                    className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.08]"
                    style={{ textWrap: 'balance' }}
                  >
                    Lost Something? Let&apos;s Find It!
                  </h1>
                  <p className="text-base text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
                    Report missing belongings, post found items across campus buildings, match reports automatically, and verify ownership safely through the college admin desk.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => (user ? navigate('report-lost') : handleSignIn())}
                      className="px-5 py-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors whitespace-nowrap"
                    >
                      Report Lost Item
                    </button>
                    <button
                      type="button"
                      onClick={() => (user ? navigate('report-found') : handleSignIn())}
                      className="px-5 py-3 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium transition-colors whitespace-nowrap"
                    >
                      Report Found Item
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('browse')}
                      className="px-5 py-3 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium transition-colors whitespace-nowrap"
                    >
                      Browse Items
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-800 min-h-[280px]">
                  <img
                    src={GENERATED_IMAGES.hero}
                    alt="Modern university campus library courtyard"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </section>

              {/* Full-width live KPI strip */}
              <section className="grid grid-cols-2 md:grid-cols-4 border-y border-slate-200 dark:border-slate-800 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800">
                {[
                  { label: 'Total Reports', value: liveStats.total, note: 'Logged on campus' },
                  { label: 'Recovered Items', value: liveStats.recovered, note: 'Verified returns' },
                  { label: 'Active Listings', value: liveStats.active, note: 'Open or pending' },
                  { label: 'Campus Zones', value: CAMPUS_ZONES.length, note: 'Tracked buildings' },
                ].map((stat) => (
                  <div key={stat.label} className="px-4 sm:px-6 py-6 text-center md:text-left">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{stat.label}</p>
                    <p className="text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                      {stat.value}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{stat.note}</p>
                  </div>
                ))}
              </section>

              {/* How It Works */}
              <section className="space-y-6">
                <div className="max-w-2xl">
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white">
                    How It Works
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
                    Three straightforward steps keep lost belongings moving quickly back to their owners.
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {[
                    {
                      num: '01.',
                      title: 'Report with Details & Photo',
                      body: 'Post a lost or found report with the building zone, date, distinguishing features, and optional photo.',
                    },
                    {
                      num: '02.',
                      title: 'Automatic Smart Matching',
                      body: 'CampusFind compares names, categories, descriptions, and locations to surface 0–100% match scores.',
                    },
                    {
                      num: '03.',
                      title: 'Verify & Recover Securely',
                      body: 'Submit private ownership proof, let admins verify the claim, and pick up your item with a QR reference.',
                    },
                  ].map((step) => (
                    <div
                      key={step.num}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2"
                    >
                      <p className="font-mono text-sm font-semibold text-blue-600 dark:text-blue-400">{step.num}</p>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{step.title}</h3>
                      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{step.body}</p>
                    </div>
                  ))}
                </div>
              </section>

              {/* Interactive Campus Map */}
              <section>
                <CampusMap
                  items={items}
                  selectedLocation={filterLocation}
                  onSelectLocation={(loc) => {
                    setFilterLocation(loc);
                    if (loc) navigate('browse');
                  }}
                />
              </section>

              {/* Recent Reports */}
              <section className="space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white">
                      Recently Reported Items
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                      Latest lost and found reports verified across campus buildings.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('browse')}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    View all reports
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

                {itemsLoading ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {[1, 2, 3].map((k) => (
                      <div key={k} className="h-80 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
                    ))}
                  </div>
                ) : items.length === 0 ? (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-4">
                    <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      No campus reports yet
                    </p>
                    <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                      Sign in with your college Google account to post the first lost or found report—or load sample listings from the Admin Console.
                    </p>
                    {!user && (
                      <div className="flex justify-center pt-1">
                        <GoogleSignInButton onClick={handleSignIn} busy={signingIn} />
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {items.slice(0, 6).map((item) => (
                      <ItemCard key={item.id} item={item} onSelect={openItemDetail} />
                    ))}
                  </div>
                )}
              </section>

              {/* Footer */}
              <footer className="border-t border-slate-200 dark:border-slate-800 pt-8 pb-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
                <span>CampusFind · College Lost &amp; Found Management</span>
                <div className="flex items-center gap-5">
                  <button type="button" onClick={() => navigate('browse')} className="hover:text-slate-900 dark:hover:text-slate-200">
                    Browse Catalog
                  </button>
                  <button type="button" onClick={() => navigate('poster')} className="hover:text-slate-900 dark:hover:text-slate-200">
                    Notice Posters
                  </button>
                  <button type="button" onClick={() => navigate('help')} className="hover:text-slate-900 dark:hover:text-slate-200">
                    Help Desk
                  </button>
                </div>
              </footer>
            </div>
          )}

          {/* INTERNAL PAGES */}
          {page !== 'home' && (
            <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
              {/* BROWSE ITEMS */}
              {page === 'browse' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Browse Campus Items</h1>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                        Try natural search like &ldquo;I lost my black wallet near the library yesterday&rdquo;.
                      </p>
                    </div>
                    <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setBrowseView('grid')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md ${
                          browseView === 'grid'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <Grid2X2 className="w-3.5 h-3.5" />
                        Grid
                      </button>
                      <button
                        type="button"
                        onClick={() => setBrowseView('map')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md ${
                          browseView === 'map'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <MapIcon className="w-3.5 h-3.5" />
                        Map
                      </button>
                    </div>
                  </div>

                  {/* Smart Search & Filter Bar */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
                    <form onSubmit={handleSmartSearch} className="flex flex-col sm:flex-row gap-2.5">
                      <div className="relative flex-1">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search items or describe what you lost in plain English..."
                          className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={smartSearching}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium whitespace-nowrap disabled:opacity-60"
                      >
                        <Sparkles className="w-4 h-4" />
                        {smartSearching ? 'Searching…' : 'Smart Search'}
                      </button>
                    </form>

                    {smartSummary && (
                      <div className="flex items-center justify-between gap-3 text-xs text-violet-700 dark:text-violet-400">
                        <span>{smartSummary}</span>
                        <button type="button" onClick={resetFilters} className="underline shrink-0">
                          Clear
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                      <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                        {(['All', 'Lost', 'Found'] as const).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setFilterType(t)}
                            className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                              filterType === t
                                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                      <select
                        value={filterCategory}
                        onChange={(e) => setFilterCategory(e.target.value)}
                        className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                      >
                        <option value="">All Categories</option>
                        {categoryNames.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                      <select
                        value={filterLocation}
                        onChange={(e) => setFilterLocation(e.target.value)}
                        className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                      >
                        <option value="">All Locations</option>
                        {CAMPUS_ZONES.map((z) => (
                          <option key={z.id} value={z.name}>{z.name}</option>
                        ))}
                      </select>
                      <input
                        type="date"
                        value={filterDate}
                        onChange={(e) => setFilterDate(e.target.value)}
                        aria-label="Filter from date"
                        className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                      />
                    </div>
                  </div>

                  {browseView === 'map' && (
                    <CampusMap
                      items={filteredItems}
                      selectedLocation={filterLocation}
                      onSelectLocation={setFilterLocation}
                    />
                  )}

                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono tabular-nums">{filteredItems.length} item(s) shown</span>
                    {(filterCategory || filterLocation || filterDate || filterType !== 'All' || searchQuery) && (
                      <button type="button" onClick={resetFilters} className="text-blue-600 dark:text-blue-400 hover:underline">
                        Reset filters
                      </button>
                    )}
                  </div>

                  {filteredItems.length === 0 ? (
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center space-y-3">
                      <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                        No matching items found
                      </p>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        Try clearing filters or submit a lost/found report so CampusFind notifies you when a match arrives.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                      {filteredItems.map((item) => (
                        <ItemCard key={item.id} item={item} onSelect={openItemDetail} />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* DASHBOARD */}
              {page === 'dashboard' && (
                !user ? (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-4 max-w-lg mx-auto">
                    <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Sign in to view your dashboard</h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      Track your reported items, review smart match alerts, manage ownership claims, and sync with Google Workspace.
                    </p>
                    <div className="flex justify-center pt-2">
                      <GoogleSignInButton onClick={handleSignIn} busy={signingIn} />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-8">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                          Welcome, {profile?.displayName || user.displayName}
                        </h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                          {profile?.department || 'Campus Member'}
                          {profile?.collegeId ? ` · ID ${profile.collegeId}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => navigate('report-lost')}
                          className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
                        >
                          Report Lost
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('report-found')}
                          className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          Report Found
                        </button>
                      </div>
                    </div>

                    {/* KPI cards */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      {[
                        { label: 'My Lost Reports', value: liveStats.lostByMe },
                        { label: 'My Found Reports', value: liveStats.foundByMe },
                        { label: 'Potential Matches', value: matches.length },
                        { label: 'Pending Claims', value: liveStats.pendingClaims },
                      ].map((kpi) => (
                        <div key={kpi.label} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                          <p className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</p>
                          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                            {kpi.value}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                      {/* Potential Matches */}
                      <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                          Smart Match Suggestions
                        </h2>
                        {matches.length === 0 ? (
                          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg">
                            Matches appear automatically when a lost report overlaps with a found campus item.
                          </div>
                        ) : (
                          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                            {matches.map((m) => (
                              <li key={m.id} className="py-3.5 flex items-start justify-between gap-4">
                                <div className="space-y-1 min-w-0">
                                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                    {m.foundItemName || 'Found Item'} ↔ {m.lostItemName || 'Lost Item'}
                                  </p>
                                  <p className="text-xs text-slate-500 dark:text-slate-400">
                                    {m.foundLocation} · {m.foundDate}
                                  </p>
                                  {m.matchReason && (
                                    <p className="text-xs text-slate-600 dark:text-slate-300">{m.matchReason}</p>
                                  )}
                                </div>
                                <div className="text-right shrink-0 space-y-1">
                                  <p className="text-sm font-bold font-mono tabular-nums text-violet-700 dark:text-violet-400">
                                    {m.matchScore}%
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const found = items.find((i) => i.id === m.foundItemId);
                                      if (found) openItemDetail(found);
                                    }}
                                    className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                                  >
                                    Inspect
                                  </button>
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      {/* Notifications */}
                      <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                        <div className="flex items-center justify-between">
                          <h2 className="text-base font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
                            <Bell className="w-4 h-4 text-blue-600" />
                            Notifications
                          </h2>
                          <span className="text-xs font-mono tabular-nums text-slate-500">
                            {liveStats.unreadNotifs} unread
                          </span>
                        </div>
                        {notifications.length === 0 ? (
                          <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
                            You&apos;re all caught up.
                          </p>
                        ) : (
                          <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
                            {notifications.map((n) => (
                              <li key={n.id}>
                                <button
                                  type="button"
                                  onClick={() => markNotifRead(n)}
                                  className={`w-full text-left py-3 px-2 rounded-lg transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                                    n.isRead ? 'opacity-70' : ''
                                  }`}
                                >
                                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                                    {n.title}
                                  </p>
                                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                                    {n.message}
                                  </p>
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  </div>
                )
              )}

              {/* REPORT LOST / FOUND */}
              {(page === 'report-lost' || page === 'report-found') && (
                !user ? (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-4 max-w-lg mx-auto">
                    <h2 className="text-lg font-semibold">Sign in to report an item</h2>
                    <div className="flex justify-center">
                      <GoogleSignInButton onClick={handleSignIn} busy={signingIn} />
                    </div>
                  </div>
                ) : (
                  <ReportItemForm
                    itemType={page === 'report-lost' ? 'Lost' : 'Found'}
                    categories={categoryNames}
                    onSubmit={handleCreateItem}
                    onCancel={() => navigate('dashboard')}
                    notify={notify}
                  />
                )
              )}

              {/* ITEM DETAIL */}
              {page === 'item-detail' && selectedItem && (
                <ItemDetailView
                  item={selectedItem}
                  currentUserId={user?.uid}
                  isSignedIn={!!user}
                  onBack={() => navigate('browse')}
                  onRequireSignIn={handleSignIn}
                  onSubmitClaim={handleSubmitClaim}
                  onFlagItem={handleFlagItem}
                  onOpenPosterStudio={(item) => {
                    setPosterItem(item);
                    navigate('poster');
                  }}
                  notify={notify}
                />
              )}

              {/* CLAIMS TRACKING */}
              {page === 'claims' && (
                <div className="space-y-6">
                  <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Claim Requests &amp; Tracking</h1>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                      Private ownership proof stays hidden from public listings.
                    </p>
                  </div>
                  {claims.length === 0 ? (
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
                      No claim requests yet. Open any item listing to submit an ownership claim.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {claims.map((c) => (
                        <div
                          key={c.id}
                          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{c.itemName}</h3>
                            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                              Status: {c.status}
                            </span>
                          </div>
                          <p className="text-sm text-slate-600 dark:text-slate-400">{c.proofDescription}</p>
                          {c.adminRemarks && (
                            <p className="text-xs text-blue-700 dark:text-blue-400 pt-1">
                              Reviewer remarks: {c.adminRemarks}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* POSTER STUDIO */}
              {page === 'poster' && (
                <PosterStudio
                  initialItem={posterItem}
                  hasWorkspaceToken={!!accessToken}
                  onSaveToDrive={(fileName, svgText) => setDriveSaveConfirm({ fileName, svgText })}
                />
              )}

              {/* GOOGLE WORKSPACE HUB */}
              {page === 'workspace' && (
                <WorkspaceHub
                  accessToken={accessToken}
                  onReconnect={handleSignIn}
                  items={items}
                  claims={claims}
                  notify={notify}
                />
              )}

              {/* ADMIN / FACULTY PANEL */}
              {page === 'admin' && (isAdmin || isFaculty) && (
                <AdminPanel
                  isAdmin={isAdmin}
                  items={items}
                  claims={claims}
                  users={allUsers}
                  flags={flags}
                  categories={categories}
                  accessToken={accessToken}
                  onApproveClaim={handleApproveClaim}
                  onRejectClaim={handleRejectClaim}
                  onMarkRecovered={handleMarkRecovered}
                  onDeleteItem={handleDeleteItem}
                  onAddCategory={handleAddCategory}
                  onDeleteCategory={handleDeleteCategory}
                  onResolveFlag={handleResolveFlag}
                  onSeedDemoData={handleSeedDemoData}
                  notify={notify}
                />
              )}

              {/* PROFILE */}
              {page === 'profile' && user && (
                <form
                  onSubmit={handleSaveProfile}
                  className="max-w-xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
                >
                  <div>
                    <h1 className="text-xl font-bold text-slate-900 dark:text-white">Campus Profile</h1>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      Private contact details are isolated and only visible to you and campus admins.
                    </p>
                  </div>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium mb-1">Full Name</label>
                      <input
                        type="text"
                        required
                        value={profName}
                        onChange={(e) => setProfName(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">College Email</label>
                      <input
                        type="email"
                        disabled
                        value={user.email || ''}
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/50 text-slate-500"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-sm font-medium mb-1">Student / Faculty ID</label>
                        <input
                          type="text"
                          value={profCollegeId}
                          onChange={(e) => setProfCollegeId(e.target.value)}
                          placeholder="e.g. 26CS3339"
                          className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium mb-1">Role</label>
                        <input
                          type="text"
                          disabled
                          value={isAdmin ? 'Admin' : profRole === 'faculty' ? 'Faculty' : 'Student'}
                          className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/50 text-slate-500 capitalize"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Department</label>
                      <select
                        value={profDept}
                        onChange={(e) => setProfDept(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      >
                        {DEPARTMENTS.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Private Phone (Optional)</label>
                      <input
                        type="tel"
                        value={profPhone}
                        onChange={(e) => setProfPhone(e.target.value)}
                        placeholder="+1 / +91 ..."
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={profSaving}
                      className="px-5 py-2.5 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60"
                    >
                      {profSaving ? 'Saving…' : 'Save Profile'}
                    </button>
                  </div>
                </form>
              )}

              {/* HELP & CONTACT */}
              {page === 'help' && (
                <div className="max-w-3xl mx-auto space-y-6">
                  <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Campus Help &amp; Lost Desk</h1>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                      Pickup guidelines, verification rules, and desk hours.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
                      <div className="inline-flex items-center gap-2 text-sm font-semibold">
                        <MapPin className="w-4 h-4 text-blue-600" />
                        Primary Collection Desk
                      </div>
                      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        Admin &amp; Lost Desk, Ground Floor beside the Main Courtyard Security Gate. Bring your physical College ID card for item release.
                      </p>
                    </div>
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
                      <div className="inline-flex items-center gap-2 text-sm font-semibold">
                        <Clock className="w-4 h-4 text-violet-600" />
                        Verification Hours
                      </div>
                      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        Monday – Friday: 09:00 AM to 05:30 PM<br />
                        Saturday: 09:30 AM to 01:00 PM
                      </p>
                    </div>
                  </div>
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-semibold">Safe Recovery Guidelines</h2>
                    <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-400 list-disc pl-5">
                      <li>Never post full ID numbers, passwords, or private phone numbers inside public item descriptions.</li>
                      <li>Submit proof of ownership privately via the Claim Request form on any item page.</li>
                      <li>Generate a printable QR Notice Poster to place on department bulletin boards.</li>
                      <li>Flag any suspicious or duplicate listing so campus admins can review it immediately.</li>
                    </ul>
                  </div>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Confirmation for Google Drive SVG poster save */}
      <ConfirmModal
        open={!!driveSaveConfirm}
        title="Save Poster to Google Drive?"
        description={
          driveSaveConfirm
            ? `Upload "${driveSaveConfirm.fileName}" directly to your connected Google Drive?`
            : ''
        }
        confirmLabel="Upload to Drive"
        onCancel={() => setDriveSaveConfirm(null)}
        onConfirm={async () => {
          if (!driveSaveConfirm || !accessToken) return;
          try {
            await uploadFileToDrive(
              accessToken,
              driveSaveConfirm.fileName,
              'image/svg+xml',
              driveSaveConfirm.svgText
            );
            notify(`Saved ${driveSaveConfirm.fileName} to Google Drive.`);
          } catch (err: any) {
            notify(err?.message || 'Drive upload failed.', 'error');
          } finally {
            setDriveSaveConfirm(null);
          }
        }}
      />
    </div>
  );
}
