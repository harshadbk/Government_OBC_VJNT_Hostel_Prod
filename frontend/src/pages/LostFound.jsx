import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiCheckCircle, FiClock, FiMapPin, FiPlus, FiSearch, FiSend } from 'react-icons/fi';
import toast from '../utils/toast';
import '../css/LostFound.css';

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || '';
const CATEGORIES = ['Electronics', 'Clothing', 'Documents', 'Keys', 'Books', 'Accessories', 'Other'];

const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const formatDate = (date) => {
  if (!date) return 'Date not provided';
  return new Date(date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
};

export default function LostFound({ user, token }) {
  const [activeTab, setActiveTab] = useState('browse');
  const [typeFilter, setTypeFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('Open');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState([]);
  const [activity, setActivity] = useState({ items: [], responses: [] });
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [respondingTo, setRespondingTo] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    type: 'Lost',
    title: '',
    category: 'Other',
    description: '',
    location: '',
    dateOccurred: today()
  });
  const [responseForm, setResponseForm] = useState({ message: '', shareContact: false });

  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();

    const load = async () => {
      setLoading(true);
      try {
        if (activeTab === 'mine' && token) {
          const res = await fetch(`${apiBaseUrl}/api/lost-found/mine`, {
            headers: { Authorization: `Bearer ${token}` },
            signal: controller.signal
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.message || 'Unable to load your Lost & Found activity.');
          if (isMounted) setActivity({ items: data.items || [], responses: data.responses || [] });
          return;
        }

        const params = new URLSearchParams({
          status: statusFilter,
          ...(typeFilter !== 'All' ? { type: typeFilter } : {}),
          ...(search.trim() ? { search: search.trim() } : {})
        });
        const res = await fetch(`${apiBaseUrl}/api/lost-found?${params}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          signal: controller.signal
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Unable to load Lost & Found posts.');
        if (isMounted) setItems(data.items || []);
      } catch (error) {
        if (error.name !== 'AbortError') {
          console.error('Failed to load Lost & Found data:', error);
          toast.error(error.message || 'Unable to load Lost & Found data.');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    const timer = activeTab === 'browse' ? setTimeout(load, 200) : null;
    if (activeTab !== 'browse') load();
    return () => {
      isMounted = false;
      controller.abort();
      if (timer !== null) clearTimeout(timer);
    };
  }, [activeTab, statusFilter, typeFilter, search, token, refreshKey]);

  const handleCreatePost = async (event) => {
    event.preventDefault();
    if (!token) {
      toast.error('Please sign in to create a post.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`${apiBaseUrl}/api/lost-found`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(form)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to create your post.');
      toast.success('Your Lost & Found post is live.');
      setForm({ type: 'Lost', title: '', category: 'Other', description: '', location: '', dateOccurred: today() });
      setShowForm(false);
      setActiveTab('mine');
      setRefreshKey((value) => value + 1);
    } catch (error) {
      console.error('Failed to create a Lost & Found post:', error);
      toast.error(error.message || 'Unable to create your post.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendResponse = async (event, itemId) => {
    event.preventDefault();
    if (!token) {
      toast.error('Please sign in to contact the student who posted this.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`${apiBaseUrl}/api/lost-found/${itemId}/responses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(responseForm)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to send your message.');
      toast.success('Your message was sent privately to the student who posted this.');
      setRespondingTo(null);
      setResponseForm({ message: '', shareContact: false });
      setRefreshKey((value) => value + 1);
    } catch (error) {
      console.error('Failed to respond to a Lost & Found post:', error);
      toast.error(error.message || 'Unable to send your message.');
    } finally {
      setSubmitting(false);
    }
  };

  const updatePostStatus = async (itemId, status, responseId) => {
    try {
      const res = await fetch(`${apiBaseUrl}/api/lost-found/${itemId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status, ...(responseId ? { responseId } : {}) })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to update this post.');
      toast.success(`Post marked ${status.toLowerCase()}.`);
      setRefreshKey((value) => value + 1);
    } catch (error) {
      console.error('Failed to update a Lost & Found post:', error);
      toast.error(error.message || 'Unable to update this post.');
    }
  };

  const updateResponseStatus = async (itemId, responseId, status) => {
    try {
      const res = await fetch(`${apiBaseUrl}/api/lost-found/${itemId}/responses/${responseId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to update this message.');
      toast.success(`Message marked ${status.toLowerCase()}.`);
      setRefreshKey((value) => value + 1);
    } catch (error) {
      console.error('Failed to update a Lost & Found response:', error);
      toast.error(error.message || 'Unable to update this message.');
    }
  };

  return (
    <section className="lost-found-page">
      <div className="lost-found-container">
        <header className="lost-found-hero">
          <span className="lost-found-eyebrow">HOSTEL COMMUNITY</span>
          <h1>Lost &amp; Found</h1>
          <p>Post a lost item, share something you found, and help it get back to its owner.</p>
        </header>

        <div className="lost-found-toolbar">
          <div className="lost-found-tabs" role="tablist" aria-label="Lost and found sections">
            <button className={activeTab === 'browse' ? 'active' : ''} onClick={() => setActiveTab('browse')}>Browse posts</button>
            {user && <button className={activeTab === 'mine' ? 'active' : ''} onClick={() => setActiveTab('mine')}>My activity</button>}
          </div>
          {user && activeTab === 'browse' && (
            <button className="lost-found-primary" onClick={() => setShowForm((value) => !value)}>
              <FiPlus /> {showForm ? 'Cancel post' : 'Create a post'}
            </button>
          )}
        </div>

        {showForm && user && (
          <form className="lost-found-form" onSubmit={handleCreatePost}>
            <h2>Create a post</h2>
            <div className="lost-found-form-grid">
              <label>
                Post type
                <select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}>
                  <option value="Lost">I lost an item</option>
                  <option value="Found">I found an item</option>
                </select>
              </label>
              <label>
                Category
                <select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
                  {CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
                </select>
              </label>
              <label>
                Item name
                <input required maxLength="120" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="e.g. Blue water bottle" />
              </label>
              <label>
                Where was it lost or found?
                <input required maxLength="160" value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} placeholder="e.g. Near the library" />
              </label>
              <label>
                Date
                <input required type="date" max={today()} value={form.dateOccurred} onChange={(event) => setForm({ ...form, dateOccurred: event.target.value })} />
              </label>
              <label className="lost-found-full-width">
                Description
                <textarea required maxLength="1200" rows="4" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Add details that can help identify the item. Avoid including private information." />
              </label>
            </div>
            <button className="lost-found-primary" type="submit" disabled={submitting}>{submitting ? 'Posting…' : 'Publish post'}</button>
          </form>
        )}

        {activeTab === 'browse' ? (
          <>
            <div className="lost-found-filters">
              <label className="lost-found-search">
                <FiSearch />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search item, place, or details" />
              </label>
              <select aria-label="Filter by post type" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
                <option value="All">All types</option>
                <option value="Lost">Lost</option>
                <option value="Found">Found</option>
              </select>
              <select aria-label="Filter by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                <option value="Open">Open posts</option>
                <option value="All">All statuses</option>
                <option value="Returned">Returned</option>
                <option value="Closed">Closed</option>
              </select>
            </div>
            {loading ? <p className="lost-found-empty">Loading posts…</p> : items.length === 0 ? (
              <p className="lost-found-empty">No posts match these filters yet.</p>
            ) : (
              <div className="lost-found-list">
                {items.map((item) => (
                  <article className="lost-found-card" key={item.id}>
                    <div className="lost-found-card-top">
                      <span className={`lost-found-type ${item.type.toLowerCase()}`}>{item.type}</span>
                      <span className={`lost-found-status ${item.status.toLowerCase()}`}>{item.status}</span>
                    </div>
                    <h2>{item.title}</h2>
                    <p className="lost-found-category">{item.category}</p>
                    <p className="lost-found-description">{item.description}</p>
                    <div className="lost-found-meta">
                      <span><FiMapPin /> {item.location}</span>
                      <span><FiClock /> {formatDate(item.dateOccurred)}</span>
                    </div>
                    <p className="lost-found-byline">Posted by {item.posterName} · {formatDate(item.createdAt)}</p>
                    {item.status === 'Open' && (
                      item.isOwner ? <p className="lost-found-note">This is your post. Check My activity for messages.</p> : user ? (
                        respondingTo === item.id ? (
                          <form className="lost-found-response-form" onSubmit={(event) => handleSendResponse(event, item.id)}>
                            <label>
                              Message to the student
                              <textarea required maxLength="600" rows="3" value={responseForm.message} onChange={(event) => setResponseForm({ ...responseForm, message: event.target.value })} placeholder="Share how you can help or identify the item." />
                            </label>
                            <label className="lost-found-consent">
                              <input type="checkbox" checked={responseForm.shareContact} onChange={(event) => setResponseForm({ ...responseForm, shareContact: event.target.checked })} />
                              Share my registered phone and email privately with this poster.
                            </label>
                            <div className="lost-found-actions">
                              <button type="button" className="lost-found-secondary" onClick={() => setRespondingTo(null)}>Cancel</button>
                              <button type="submit" className="lost-found-primary" disabled={submitting}><FiSend /> Send message</button>
                            </div>
                          </form>
                        ) : (
                          <button className="lost-found-primary" onClick={() => { setRespondingTo(item.id); setResponseForm({ message: '', shareContact: false }); }}>
                            <FiSend /> {item.type === 'Lost' ? 'I found this item' : 'This item is mine'}
                          </button>
                        )
                      ) : (
                        <Link className="lost-found-secondary" to="/login">Sign in to respond</Link>
                      )
                    )}
                  </article>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="lost-found-activity">
            <section>
              <h2>My posts</h2>
              {loading ? <p className="lost-found-empty">Loading your activity…</p> : activity.items.length === 0 ? (
                <p className="lost-found-empty">You have not created any posts yet.</p>
              ) : activity.items.map((item) => (
                <article className="lost-found-card" key={item.id}>
                  <div className="lost-found-card-top">
                    <span className={`lost-found-type ${item.type.toLowerCase()}`}>{item.type}</span>
                    <span className={`lost-found-status ${item.status.toLowerCase()}`}>{item.status}</span>
                  </div>
                  <h3>{item.title}</h3>
                  <p className="lost-found-byline">{item.responses.length} response{item.responses.length === 1 ? '' : 's'}</p>
                  {item.responses.map((response) => (
                    <div className="lost-found-inbox" key={response.id}>
                      <strong>{response.responderName} · {response.status}</strong>
                      <p>{response.message}</p>
                      {response.contactInfo && (
                        <p className="lost-found-contact">
                          {response.contactInfo.phone && <span>Phone: {response.contactInfo.phone}</span>}
                          {response.contactInfo.email && <span>Email: {response.contactInfo.email}</span>}
                          {!response.contactInfo.phone && !response.contactInfo.email && <span>No registered contact details were available.</span>}
                        </p>
                      )}
                      {response.status === 'Pending' && (
                        <div className="lost-found-actions">
                          <button className="lost-found-secondary" onClick={() => updateResponseStatus(item.id, response.id, 'Declined')}>Decline</button>
                          <button className="lost-found-primary" onClick={() => updateResponseStatus(item.id, response.id, 'Contacted')}>Mark contacted</button>
                        </div>
                      )}
                      {item.status === 'Open' && ['Pending', 'Contacted'].includes(response.status) && (
                        <div className="lost-found-actions">
                          <button
                            className="lost-found-primary"
                            onClick={() => updatePostStatus(item.id, 'Returned', response.id)}
                            aria-label={`Mark ${item.title} returned with ${response.responderName}`}
                          >
                            <FiCheckCircle /> Mark returned with this student
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                  <div className="lost-found-actions">
                    {item.status === 'Open' && (
                      <>
                        <button className="lost-found-secondary" onClick={() => updatePostStatus(item.id, 'Closed')}>Close post</button>
                        <button className="lost-found-primary" onClick={() => updatePostStatus(item.id, 'Returned')}>
                          <FiCheckCircle /> {item.responses.some((response) => ['Pending', 'Contacted'].includes(response.status))
                            ? 'Mark returned without a response'
                            : 'Mark returned'}
                        </button>
                      </>
                    )}
                    {item.status === 'Closed' && <button className="lost-found-secondary" onClick={() => updatePostStatus(item.id, 'Open')}>Reopen post</button>}
                  </div>
                </article>
              ))}
            </section>

            <section>
              <h2>My responses</h2>
              {!loading && activity.responses.length === 0 ? <p className="lost-found-empty">You have not responded to any posts yet.</p> : activity.responses.map((response) => (
                <article className="lost-found-card lost-found-response-card" key={response.id}>
                  <div className="lost-found-card-top">
                    <span className={`lost-found-type ${(response.item?.type || 'Lost').toLowerCase()}`}>{response.item?.type || 'Post'}</span>
                    <span className="lost-found-status">{response.status}</span>
                  </div>
                  <h3>{response.item?.title || 'Post no longer available'}</h3>
                  <p>{response.message}</p>
                  {response.item && <p className="lost-found-byline">Post status: {response.item.status} · {response.item.location}</p>}
                  {response.status === 'Pending' && response.item && (
                    <button className="lost-found-secondary" onClick={() => updateResponseStatus(response.item.id, response.id, 'Withdrawn')}>Withdraw message</button>
                  )}
                </article>
              ))}
            </section>
          </div>
        )}
      </div>
    </section>
  );
}
