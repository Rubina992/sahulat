"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import { io, type Socket } from "socket.io-client";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
const USER_STORAGE_KEY = "sahulat-user";
const USER_CHANGE_EVENT = "sahulat-user-change";

const subscribeToUser = (callback: () => void) => {
  window.addEventListener("storage", callback);
  window.addEventListener(USER_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(USER_CHANGE_EVENT, callback);
  };
};

const getUserSnapshot = () => typeof window === "undefined" ? null : localStorage.getItem(USER_STORAGE_KEY);
const getServerUserSnapshot = () => null;

type User = { _id: string; name: string; email: string; role: "Customer" | "Provider" | "Admin"; token: string; walletBalance?: number };
type Service = { _id: string; serviceId: string; category: string; name: string; minPrice: number; maxPrice: number };
type Provider = { _id: string; name: string; ratingAvg: number; verified: boolean; areasServed: string[]; service: Service };
type Booking = { _id: string; trackingNumber: string; area: string; address: string; status: string; paid: boolean; quotedPrice: number; scheduledFor: string; customer?: { name: string }; provider?: { name: string }; service: Service; statusHistory: { status: string; changedAt: string }[] };
type Notification = { _id: string; title: string; message: string; unread: boolean };
type AdminSummary = { revenue: number; byStatus: { _id: string; count: number }[] };
type NotificationResponse = { notifications: Notification[]; unreadCount: number };
type BaseData = {
  services: Service[];
  providers: Provider[];
  bookings: Booking[];
  notifications: Notification[];
  unreadCount: number;
};
type TrackingResult = {
  error?: string;
  message?: string;
  trackingNumber?: string;
  area?: string;
  status?: string;
  service?: Pick<Service, "category" | "name">;
};

export default function Home() {
  const userSnapshot = useSyncExternalStore(subscribeToUser, getUserSnapshot, getServerUserSnapshot);
  const user = useMemo<User | null>(() => userSnapshot ? JSON.parse(userSnapshot) : null, [userSnapshot]);
  const [tab, setTab] = useState("Services");
  const [services, setServices] = useState<Service[]>([]);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [adminInvite, setAdminInvite] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("Customer");
  const [selectedService, setSelectedService] = useState("");
  const [selectedProvider, setSelectedProvider] = useState("");
  const [area, setArea] = useState("DHA");
  const [address, setAddress] = useState("");
  const [scheduledFor, setScheduledFor] = useState("");
  const [quotedPrice, setQuotedPrice] = useState("");
  const [summary, setSummary] = useState<AdminSummary | null>(null);
  const [pendingProviders, setPendingProviders] = useState<Provider[]>([]);
  const [tracking, setTracking] = useState("");
  const [trackingResult, setTrackingResult] = useState<TrackingResult | null>(null);

  const token = user?.token;
  const request = useCallback(async <T = unknown,>(path: string, options: RequestInit = {}): Promise<T> => {
    const headers = new Headers(options.headers);
    if (token) headers.set("Authorization", `Bearer ${token}`);
    if (!(options.body instanceof FormData) && options.body) headers.set("Content-Type", "application/json");
    const response = await fetch(`${API_URL}${path}`, { ...options, headers });
    const data = await response.json() as T & { message?: string };
    if (!response.ok) throw new Error(data.message || "Request failed");
    return data;
  }, [token]);

  const loadBaseData = useCallback(async (): Promise<BaseData> => {
    const [services, providers] = await Promise.all([
      request<Service[]>("/api/services"),
      request<Provider[]>("/api/providers")
    ]);
    if (!user) return { services, providers, bookings: [], notifications: [], unreadCount: 0 };
    const [bookings, notices] = await Promise.all([
      request<Booking[]>("/api/bookings"),
      request<NotificationResponse>("/api/notifications")
    ]);
    return { services, providers, bookings, notifications: notices.notifications, unreadCount: notices.unreadCount };
  }, [request, user]);

  const loadBase = useCallback(async () => {
    try {
      const data = await loadBaseData();
      setServices(data.services);
      setProviders(data.providers);
      setBookings(data.bookings);
      setNotifications(data.notifications);
      setUnread(data.unreadCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load data");
    }
  }, [loadBaseData]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const data = await loadBaseData();
        if (!active) return;
        setServices(data.services);
        setProviders(data.providers);
        setBookings(data.bookings);
        setNotifications(data.notifications);
        setUnread(data.unreadCount);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load data");
      }
    };
    void load();
    return () => { active = false; };
  }, [loadBaseData]);

  useEffect(() => {
    if (!user) return;
    let socket: Socket | null = null;
    socket = io(API_URL, { auth: { token: user.token } });
    socket.on("booking:status", () => loadBase());
    socket.on("booking:new", () => loadBase());
    return () => { socket?.disconnect(); };
  }, [loadBase, user]);

  const submitAuth = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    try {
      const data = await fetch(`${API_URL}/api/auth/${authMode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(authMode === "login"
          ? { email, password }
          : { name, email, password, role, inviteCode: adminInvite })
      }).then(async response => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.message || "Authentication failed");
        return body;
      });
      const authUser = { _id: data._id, name: data.name, email: data.email, role: data.role, walletBalance: data.walletBalance, token: data.token };
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(authUser));
      window.dispatchEvent(new Event(USER_CHANGE_EVENT));
      setAuthOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    }
  };

  const logout = () => {
    localStorage.removeItem(USER_STORAGE_KEY);
    window.dispatchEvent(new Event(USER_CHANGE_EVENT));
  };

  const submitBooking = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await request("/api/bookings", {
        method: "POST",
        body: JSON.stringify({ serviceId: selectedService, providerProfileId: selectedProvider || undefined, area, address, scheduledFor, quotedPrice })
      });
      setTab("Bookings");
      await loadBase();
    } catch (err) { setError(err instanceof Error ? err.message : "Booking failed"); }
  };

  const updateStatus = async (id: string, status: string) => {
    try {
      await request(`/api/bookings/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
      await loadBase();
    } catch (err) { setError(err instanceof Error ? err.message : "Status update failed"); }
  };

  const pay = async (booking: Booking) => {
    try {
      const payment = await request<{ amount: number; receiptNumber: string }>("/api/payments", {
        method: "POST",
        body: JSON.stringify({ bookingId: booking._id, idempotencyKey: `wallet-${booking._id}-${user?._id}` })
      });
      alert(`Paid PKR ${payment.amount}. Receipt: ${payment.receiptNumber}`);
      await loadBase();
    } catch (err) { setError(err instanceof Error ? err.message : "Payment failed"); }
  };

  const applyProvider = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      await request("/api/providers/apply", { method: "POST", body: data });
      setError("");
      alert("Provider application submitted for admin verification.");
    } catch (err) { setError(err instanceof Error ? err.message : "Application failed"); }
  };

  const loadAdmin = useCallback(async () => {
    try {
      setSummary(await request<AdminSummary>("/api/admin/summary"));
      setPendingProviders(await request<Provider[]>("/api/providers/pending"));
    } catch (err) { setError(err instanceof Error ? err.message : "Admin data failed"); }
  }, [request]);

  const verifyProvider = async (id: string, verified: boolean) => {
    await request(`/api/providers/${id}/verification`, { method: "PATCH", body: JSON.stringify({ verified }) });
    await loadAdmin();
  };

  const publicTracking = async (event: FormEvent) => {
    event.preventDefault();
    try {
      setTrackingResult(await fetch(`${API_URL}/api/bookings/tracking/${tracking}`).then(async r => {
        const d: TrackingResult = await r.json(); if (!r.ok) throw new Error(d.message || "Tracking failed"); return d;
      }));
    } catch (err) { setTrackingResult({ error: err instanceof Error ? err.message : "Not found" }); }
  };

  const markRead = async () => {
    await request("/api/notifications/read", { method: "PATCH" });
    setUnread(0);
  };

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand"><span>S</span><strong>Sahulat</strong></div>
        <nav>{["Services", "Bookings", "Track", "Notifications"].map(t => <button key={t} className={tab === t ? "active" : ""} onClick={() => { setTab(t); if (t === "Notifications" && user) markRead(); }}>{t}{t === "Notifications" && unread > 0 ? ` (${unread})` : ""}</button>)}
          {user?.role === "Provider" && <button className={tab === "Provider" ? "active" : ""} onClick={() => setTab("Provider")}>Provider</button>}
          {user?.role === "Admin" && <button className={tab === "Admin" ? "active" : ""} onClick={() => { setTab("Admin"); loadAdmin(); }}>Admin</button>}
        </nav>
        {user ? <div className="user"><b>{user.name}</b><small>{user.role}{user.role === "Customer" ? ` · PKR ${user.walletBalance ?? 0}` : ""}</small><button onClick={logout}>Logout</button></div> : <button className="primary" onClick={() => setAuthOpen(true)}>Login / Register</button>}
      </header>

      {error && <div className="alert">{error}<button onClick={() => setError("")}>×</button></div>}

      {tab === "Services" && (
        <>
          <section className="hero"><div><p>EVERYDAY HELP, ONE APP</p><h1>Apni zarurat chunein</h1><h2>Choose a service. We will get it done.</h2></div><div className="hero-card">Live booking<br/><strong>SH-2026-0001</strong></div></section>
          <section className="grid">
            {services.map(service => <article className="card" key={service._id}><div className="icon">S</div><span>{service.category}</span><h3>{service.name}</h3><p>PKR {service.minPrice.toLocaleString()}–{service.maxPrice.toLocaleString()}</p><button onClick={() => { setSelectedService(service._id); setQuotedPrice(String(service.minPrice)); setTab("Book"); }}>Book now</button></article>)}
          </section>
        </>
      )}

      {tab === "Book" && (
        <section className="panel"><h1>New booking</h1>{!user ? <button className="primary" onClick={() => setAuthOpen(true)}>Login to continue</button> : user.role !== "Customer" ? <p>Only customer accounts can create bookings.</p> : <form className="form" onSubmit={submitBooking}>
          <label>Service<select value={selectedService} onChange={e => setSelectedService(e.target.value)} required><option value="">Select</option>{services.map(s => <option key={s._id} value={s._id}>{s.name}</option>)}</select></label>
          <label>Verified provider<select value={selectedProvider} onChange={e => setSelectedProvider(e.target.value)}><option value="">Any verified provider</option>{providers.filter(p => p.verified).map(p => <option key={p._id} value={p._id}>{p.name} · {p.ratingAvg}</option>)}</select></label>
          <label>Area<input value={area} onChange={e => setArea(e.target.value)} required /></label>
          <label>Address<textarea value={address} onChange={e => setAddress(e.target.value)} /></label>
          <label>Schedule<input type="datetime-local" value={scheduledFor} onChange={e => setScheduledFor(e.target.value)} required /></label>
          <label>Quoted price (PKR)<input type="number" min="0" value={quotedPrice} onChange={e => setQuotedPrice(e.target.value)} required /></label>
          <button className="primary" type="submit">Request booking</button>
        </form>}</section>
      )}

      {tab === "Bookings" && <section className="panel"><h1>My bookings</h1>{!user ? <p>Please login.</p> : <div className="booking-list">{bookings.map(b => <article className="booking" key={b._id}><div><small>{b.trackingNumber}</small><h3>{b.service?.name}</h3><p>{b.area} · PKR {b.quotedPrice}</p></div><div><b className={`status ${b.status.toLowerCase().replaceAll(" ","-")}`}>{b.status}</b>{b.customer && <small>{b.customer.name}</small>}</div><div className="actions">{user.role === "Customer" && !b.paid && <button onClick={() => pay(b)}>Pay wallet</button>}
          {user.role === "Provider" && ["Accepted","On the way","In Progress","Completed","Cancelled"].map(s => <button key={s} onClick={() => updateStatus(b._id,s)}>{s}</button>)}</div></article>)}</div>}</section>}

      {tab === "Track" && <section className="panel narrow"><h1>Public tracking</h1><form className="form" onSubmit={publicTracking}><label>Tracking number<input value={tracking} onChange={e => setTracking(e.target.value.toUpperCase())} placeholder="SH-2026-0001" /></label><button className="primary">Track</button></form>{trackingResult && (trackingResult.error ? <p className="alert">{trackingResult.error}</p> : <div className="tracking-result"><b>{trackingResult.trackingNumber}</b><p>{trackingResult.service?.name} · {trackingResult.area}</p><h2>{trackingResult.status}</h2></div>)}</section>}

      {tab === "Notifications" && <section className="panel"><h1>Notifications</h1>{!user ? <p>Please login to view notifications.</p> : notifications.length ? notifications.map(n => <article className="notice" key={n._id}><b>{n.title}</b><p>{n.message}</p></article>) : <p>No notifications yet.</p>}</section>}

      {tab === "Provider" && user?.role === "Provider" && <section className="panel"><h1>Provider application</h1><form className="form" onSubmit={applyProvider} encType="multipart/form-data"><label>Service<select name="serviceId" required><option value="">Select</option>{services.map(s => <option key={s._id} value={s.serviceId}>{s.name}</option>)}</select></label><label>Areas served<input name="areasServed" placeholder="DHA, Clifton" /></label><label>Documents (PDF/JPG/PNG)<input name="documents" type="file" accept=".pdf,.jpg,.jpeg,.png" multiple /></label><button className="primary" type="submit">Submit for verification</button></form></section>}

      {tab === "Admin" && user?.role === "Admin" && <section className="panel"><h1>Admin dashboard</h1>{summary && <div className="summary"><article><span>Revenue</span><strong>PKR {summary.revenue.toLocaleString()}</strong></article><article><span>Bookings</span><strong>{summary.byStatus.reduce((n, r) => n + r.count, 0)}</strong></article><article><span>Pending providers</span><strong>{pendingProviders.length}</strong></article></div>}<h2>Provider verification</h2>{pendingProviders.map(p => <article className="booking" key={p._id}><div><h3>{p.name}</h3><p>{p.service?.name}</p></div><div className="actions"><button onClick={() => verifyProvider(p._id, true)}>Verify</button><button onClick={() => verifyProvider(p._id, false)}>Reject</button></div></article>)}</section>}

      {authOpen && <div className="modal-backdrop"><div className="modal"><button className="close" onClick={() => setAuthOpen(false)}>×</button><h2>{authMode === "login" ? "Welcome to Sahulat" : "Create account"}</h2><div className="auth-tabs"><button className={authMode === "login" ? "active" : ""} onClick={() => setAuthMode("login")}>Login</button><button className={authMode === "register" ? "active" : ""} onClick={() => setAuthMode("register")}>Register</button></div><form className="form" onSubmit={submitAuth}>{authMode === "register" && <><label>Name<input value={name} onChange={e => setName(e.target.value)} required /></label><label>Role<select value={role} onChange={e => setRole(e.target.value)}><option>Customer</option><option>Provider</option><option>Admin</option></select></label>{role === "Admin" && <label>Invite code<input value={adminInvite} onChange={e => setAdminInvite(e.target.value)} required /></label>}</>}<label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} required /></label><label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} required /></label><button className="primary" type="submit">{authMode === "login" ? "Login" : "Register"}</button></form></div></div>}
    </main>
  );
}

