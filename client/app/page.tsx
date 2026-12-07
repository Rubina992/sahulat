
"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";

type Post = {
  _id: string;
  title: string;
  description: string;
  category?: string;
  author?: {
    _id?: string;
    name?: string;
  };
  createdAt?: string;
};

type AuthUser = {
  _id: string;
  token: string;
  name: string;
  email: string;
};

type Comment = {
  _id: string;
  text: string;
  user?: {
    _id?: string;
    name?: string;
  };
  createdAt?: string;
};

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

const fetchPosts = async (): Promise<Post[]> => {
  const response = await fetch(`${API_URL}/api/posts`);
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "Posts could not be loaded");
  return data;
};

export default function Home() {
  const [post, setPost] = useState("");
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const [comments, setComments] = useState<Record<string, Comment[]>>({});
  const [openComments, setOpenComments] = useState<string[]>([]);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentSubmitting, setCommentSubmitting] = useState<string | null>(null);
  const [commentLoading, setCommentLoading] = useState<Record<string, boolean>>({});
  const [category, setCategory] = useState("General");
  const [search, setSearch] = useState("");
  const [deletingPost, setDeletingPost] = useState<string | null>(null);
  const [deletingComment, setDeletingComment] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const handleUnauthorized = () => {
    localStorage.removeItem("sahulat-user");
    setUser(null);
    setError("Session expired. Please log in again.");
  };

  const loadPosts = async () => {
    try {
      setPosts(await fetchPosts());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Posts could not be loaded");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetchPosts()
      .then((data) => {
        if (active) setPosts(data);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Posts could not be loaded");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const storedUser = localStorage.getItem("sahulat-user");
    if (storedUser) {
      try {
        const parsedUser = JSON.parse(storedUser) as AuthUser;
        Promise.resolve().then(() => {
          if (active) setUser(parsedUser);
        });
        if (!parsedUser._id) {
          fetch(`${API_URL}/api/auth/me`, {
            headers: { Authorization: `Bearer ${parsedUser.token}` }
          })
            .then((response) => response.ok ? response.json() : null)
            .then((data) => {
              if (!data || !active) return;
              const currentUser = { ...parsedUser, _id: data._id, name: data.name, email: data.email };
              setUser(currentUser);
              localStorage.setItem("sahulat-user", JSON.stringify(currentUser));
            })
            .catch(() => undefined);
        }
      } catch {
        localStorage.removeItem("sahulat-user");
      }
    }

    return () => {
      active = false;
    };
  }, []);

  const createPost = async () => {
    if (!post.trim()) return;
    if (!user) {
      setAuthMode("register");
      setError("");
      setAuthOpen(true);
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/api/posts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${user.token}`
        },
        body: JSON.stringify({
          title: post.trim().slice(0, 80),
          description: post.trim(),
          category
        })
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 401) {
          localStorage.removeItem("sahulat-user");
          setUser(null);
        }
        throw new Error(data.message || "Post could not be shared");
      }
      setPost("");
      setLoading(true);
      await loadPosts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Post could not be shared");
    } finally {
      setSubmitting(false);
    }
  };

  const submitAuth = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setAuthSubmitting(true);
    try {
      const endpoint = authMode === "login" ? "/login" : "/register";
      const response = await fetch(`${API_URL}/api/auth${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          authMode === "login"
            ? { email, password }
            : { name, email, password }
        )
      });
      const data = await response.json();
      if (!response.ok) {
        if (authMode === "login" && data.message === "Invalid email or password") {
          throw new Error("Email ya password ghalat hai. Agar account nahi hai to Register karein.");
        }
        throw new Error(data.message || "Authentication failed");
      }

      const authUser = {
        _id: data._id,
        token: data.token,
        name: data.name,
        email: data.email
      };
      localStorage.setItem("sahulat-user", JSON.stringify(authUser));
      setUser(authUser);
      setAuthOpen(false);
      setPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setAuthSubmitting(false);
    }
  };

  const logout = () => {
    localStorage.removeItem("sahulat-user");
    setUser(null);
  };

  const toggleComments = async (postId: string) => {
    if (openComments.includes(postId)) {
      setOpenComments(openComments.filter((id) => id !== postId));
      return;
    }

    setOpenComments([...openComments, postId]);
    if (!comments[postId]) {
      setCommentLoading((current) => ({ ...current, [postId]: true }));
      try {
        const response = await fetch(`${API_URL}/api/comments/${postId}`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Comments could not be loaded");
        setComments((current) => ({ ...current, [postId]: data }));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Comments could not be loaded");
      } finally {
        setCommentLoading((current) => ({ ...current, [postId]: false }));
      }
    }
  };

  const submitComment = async (postId: string) => {
    const text = commentDrafts[postId]?.trim();
    if (!text) return;
    if (!user) {
      setAuthMode("login");
      setAuthOpen(true);
      return;
    }

    setCommentSubmitting(postId);
    setError("");
    try {
      const response = await fetch(`${API_URL}/api/comments/${postId}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${user.token}`
        },
        body: JSON.stringify({ text })
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 401) handleUnauthorized();
        throw new Error(data.message || "Comment could not be added");
      }
      setComments((current) => ({
        ...current,
        [postId]: [
          { _id: data._id, text: data.text, user: { _id: user._id, name: user.name } },
          ...(current[postId] || [])
        ]
      }));
      setCommentDrafts((current) => ({ ...current, [postId]: "" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Comment could not be added");
    } finally {
      setCommentSubmitting(null);
    }
  };

  const deletePost = async (postId: string) => {
    if (!user || !window.confirm("Is post ko delete karna hai?")) return;

    setDeletingPost(postId);
    setError("");
    try {
      const response = await fetch(`${API_URL}/api/posts/${postId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${user.token}` }
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 401) handleUnauthorized();
        throw new Error(data.message || "Post could not be deleted");
      }
      setPosts((current) => current.filter((item) => item._id !== postId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Post could not be deleted");
    } finally {
      setDeletingPost(null);
    }
  };

  const deleteComment = async (postId: string, commentId: string) => {
    if (!user) return;

    setDeletingComment(commentId);
    setError("");
    try {
      const response = await fetch(`${API_URL}/api/comments/${commentId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${user.token}` }
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 401) handleUnauthorized();
        throw new Error(data.message || "Comment could not be deleted");
      }
      setComments((current) => ({
        ...current,
        [postId]: (current[postId] || []).filter((comment) => comment._id !== commentId)
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Comment could not be deleted");
    } finally {
      setDeletingComment(null);
    }
  };

  const visiblePosts = posts.filter((item) => {
    const query = search.trim().toLowerCase();
    return (
      item.description.toLowerCase().includes(query) ||
      item.category?.toLowerCase().includes(query)
    );
  });

  const myPosts = posts.filter((item) =>
    item.author?._id
      ? item.author._id === user?._id
      : item.author?.name === user?.name
  );

  return (
    <main className="min-h-screen bg-gray-100">
      <nav className="bg-white shadow px-4 py-4 sm:px-5">
        <div className="mx-auto flex max-w-4xl flex-wrap justify-between items-center gap-3">
        <h1 className="text-3xl font-bold text-blue-600">Sahulat</h1>
        <div className="flex flex-wrap gap-3 sm:gap-5 items-center text-gray-700">
          <span>Home</span>
          {user ? (
            <>
              <button
                className="text-blue-600"
                onClick={() => setProfileOpen(true)}
              >
                Profile
              </button>
              <span>{user.name}</span>
              <button className="text-blue-600" onClick={logout}>Logout</button>
            </>
          ) : (
            <button
              className="text-blue-600"
              onClick={() => {
                setAuthMode("login");
                setError("");
                setAuthOpen(true);
              }}
            >
              Login
            </button>
          )}
        </div>
        </div>
      </nav>

      <section className="max-w-2xl mx-auto p-5">
        <h2 className="text-2xl font-bold mb-5">Welcome to Sahulat!</h2>

        <div className="bg-white p-5 rounded-xl shadow mb-6">
          <h3 className="font-bold mb-3">Create a Post</h3>
          <textarea
            value={post}
            onChange={(event) => setPost(event.target.value)}
            placeholder="What's on your mind?"
            className="w-full border rounded-lg p-3 mb-3"
            rows={4}
            maxLength={1000}
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="rounded-lg border px-3 py-2"
            >
              <option>General</option>
              <option>News</option>
              <option>Jobs</option>
              <option>Education</option>
              <option>Community</option>
            </select>
            <button
              onClick={createPost}
              disabled={submitting || !post.trim()}
              className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-60"
            >
              {submitting ? "Sharing..." : "Share Post"}
            </button>
          </div>
        </div>

        {error && !authOpen && (
          <p className="mb-4 rounded-lg bg-red-50 p-3 text-red-700">{error}</p>
        )}

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-xl font-bold">Recent Posts</h3>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search posts..."
            className="w-full rounded-lg border px-3 py-2 sm:w-64"
          />
        </div>

        {loading ? (
          <p className="text-gray-500">Loading posts...</p>
        ) : visiblePosts.length === 0 ? (
          <p className="text-gray-500">
            {search.trim() ? "Koi matching post nahi mili." : "No posts yet."}
          </p>
        ) : (
          visiblePosts.map((item) => (
            <div key={item._id} className="bg-white p-5 rounded-xl shadow mb-4">
              <div className="mb-2 flex items-center justify-between gap-3">
                {item.category && (
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
                    {item.category}
                  </span>
                )}
                {user?._id && item.author?._id === user._id && (
                  <button
                    type="button"
                    onClick={() => deletePost(item._id)}
                    disabled={deletingPost === item._id}
                    className="text-sm text-red-600 disabled:opacity-60"
                  >
                    {deletingPost === item._id ? "Deleting..." : "Delete"}
                  </button>
                )}
              </div>
              <p className="whitespace-pre-wrap">{item.description}</p>
              {item.author?.name && (
                <p className="mt-2 text-sm text-gray-500">
                  By {item.author.name}
                  {item.createdAt && ` · ${new Date(item.createdAt).toLocaleString()}`}
                </p>
              )}
              <button
                type="button"
                onClick={() => toggleComments(item._id)}
                className="mt-3 text-sm font-medium text-blue-600"
              >
                {openComments.includes(item._id) ? "Hide comments" : "View comments"}
              </button>

              {openComments.includes(item._id) && (
                <div className="mt-3 border-t pt-3">
                  {commentLoading[item._id] ? (
                    <p className="mb-3 text-sm text-gray-500">Loading comments...</p>
                  ) : comments[item._id]?.length ? (
                    comments[item._id].map((comment) => (
                      <div key={comment._id} className="mb-3 rounded-lg bg-gray-50 p-3">
                        <p className="text-sm">{comment.text}</p>
                        <div className="mt-1 flex items-center justify-between gap-2">
                          {comment.user?.name && (
                            <p className="text-xs text-gray-500">By {comment.user.name}</p>
                          )}
                          {user?._id && comment.user?._id === user._id && (
                            <button
                              type="button"
                              onClick={() => deleteComment(item._id, comment._id)}
                              disabled={deletingComment === comment._id}
                              className="text-xs text-red-600 disabled:opacity-60"
                            >
                              {deletingComment === comment._id ? "Deleting..." : "Delete"}
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="mb-3 text-sm text-gray-500">No comments yet.</p>
                  )}
                  <div className="flex gap-2">
                    <input
                      value={commentDrafts[item._id] || ""}
                      maxLength={500}
                      onChange={(event) =>
                        setCommentDrafts((current) => ({
                          ...current,
                          [item._id]: event.target.value
                        }))
                      }
                      placeholder="Write a comment..."
                      className="min-w-0 flex-1 rounded border px-3 py-2"
                    />
                    <button
                      type="button"
                      onClick={() => submitComment(item._id)}
                      disabled={commentSubmitting === item._id}
                      className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-60"
                    >
                      Add
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </section>

      {profileOpen && user && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-start justify-between">
              <div>
                <h3 className="text-xl font-bold">{user.name}</h3>
                <p className="text-sm text-gray-500">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                className="text-gray-500"
              >
                Close
              </button>
            </div>

            <h4 className="mb-3 font-bold">My Posts</h4>
            {myPosts.length === 0 ? (
              <p className="text-sm text-gray-500">You have not shared any posts yet.</p>
            ) : (
              myPosts.map((item) => (
                  <div key={item._id} className="mb-3 rounded-lg bg-gray-50 p-4">
                    <p>{item.description}</p>
                  </div>
                ))
            )}
          </div>
        </div>
      )}

      {authOpen && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={submitAuth}
            className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl"
          >
            <h3 className="mb-4 text-xl font-bold">
              {authMode === "login" ? "Login" : "Create Account"}
            </h3>
            {error && (
              <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {error}
              </p>
            )}
            {authMode === "register" && (
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Name"
                required
                className="mb-3 w-full rounded border p-3"
              />
            )}
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Email"
              required
              className="mb-3 w-full rounded border p-3"
            />
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Password"
              required
              className="mb-4 w-full rounded border p-3"
            />
            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full rounded-lg bg-blue-600 py-3 text-white"
            >
              {authSubmitting ? "Please wait..." : authMode === "login" ? "Login" : "Register"}
            </button>
            <button
              type="button"
              disabled={authSubmitting}
              onClick={() =>
                setAuthMode(authMode === "login" ? "register" : "login")
              }
              className="mt-3 w-full text-sm text-blue-600"
            >
              {authMode === "login"
                ? "Need an account? Register"
                : "Already have an account? Login"}
            </button>
            <button
              type="button"
              onClick={() => setAuthOpen(false)}
              className="mt-2 w-full text-sm text-gray-500"
            >
              Cancel
            </button>
          </form>
        </div>
      )}
    </main>
  );
}
