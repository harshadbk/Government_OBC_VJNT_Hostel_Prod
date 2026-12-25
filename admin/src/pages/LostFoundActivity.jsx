import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiCalendar, FiClock, FiMapPin, FiMessageSquare, FiPackage, FiRefreshCcw, FiSearch, FiX } from 'react-icons/fi';
import Sidebar from '../components/Sidebar';
import toast from '../utils/toast';
import '../css/LostFoundActivity.css';

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || '';
const PAGE_SIZE = 25;

const formatDate = (value, includeTime = false) => {
  if (!value) return 'Not provided';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not provided';
  return date.toLocaleString(undefined, includeTime
    ? { dateStyle: 'medium', timeStyle: 'short' }
    : { dateStyle: 'medium' });
};

const getAdminToken = () => {
  const token = localStorage.getItem('adminToken');
  if (!token || token === 'null' || token === 'undefined') {
    localStorage.removeItem('adminToken');
    return null;
  }
  return token;
};

export default function LostFoundActivity({ onLogout }) {
  const [items, setItems] = useState([]);
  const [stats, setStats] = useState({ total: 0, byStatus: {}, byType: {} });
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [page, setPage] = useState(1);
  const [typeFilter, setTypeFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedId, setSelectedId] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const navigate = useNavigate();
  const dialogRef = useRef(null);
  const activityButtonRef = useRef(null);

  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();
    const loadActivity = async () => {
      const token = getAdminToken();
      if (!token) {
        if (typeof onLogout === 'function') onLogout();
        navigate('/login');
        return;
      }

      setLoading(true);
      try {
        const params = new URLSearchParams({
          type: typeFilter,
          status: statusFilter,
          page: String(page),
          limit: String(PAGE_SIZE),
          ...(search.trim() ? { search: search.trim() } : {})
        });
        const response = await fetch(`${apiBaseUrl}/api/lost-found/admin/all?${params}`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal
        });
        if (response.status === 401 || response.status === 403) {
          if (typeof onLogout === 'function') onLogout();
          navigate('/login');
          return;
        }
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'Unable to load Lost & Found activity.');
        if (isMounted) {
          setItems(data.items || []);
          setStats(data.stats || { total: 0, byStatus: {}, byType: {} });
          setTotal(data.total || 0);
          setTotalPages(data.totalPages || 0);
        }
      } catch (error) {
        if (error.name !== 'AbortError') {
          console.error('Failed to load Lost & Found admin activity:', error);
          toast.error(error.message || 'Unable to load Lost & Found activity.');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    };

    const timer = search ? setTimeout(loadActivity, 250) : null;
    if (!search) loadActivity();
    return () => {
      isMounted = false;
      controller.abort();
      if (timer !== null) clearTimeout(timer);
    };
  }, [typeFilter, statusFilter, search, page, refreshKey, navigate, onLogout]);

  useEffect(() => {
    if (!selectedId) {
      setSelectedItem(null);
      return undefined;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.focus();
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setSelectedId(null);
    };
    document.addEventListener('keydown', closeOnEscape);
    let isMounted = true;
    const controller = new AbortController();
    const loadDetails = async () => {
      const token = getAdminToken();
      if (!token) return;
      setDetailLoading(true);
      try {
        const response = await fetch(`${apiBaseUrl}/api/lost-found/admin/${selectedId}`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal
        });
        if (response.status === 401 || response.status === 403) {
          if (typeof onLogout === 'function') onLogout();
          navigate('/login');
          return;
        }
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'Unable to load post activity.');
        if (isMounted) setSelectedItem(data.item);
      } catch (error) {
        if (error.name !== 'AbortError') {
          console.error('Failed to load Lost & Found post details:', error);
          toast.error(error.message || 'Unable to load post activity.');
        }
      } finally {
        if (isMounted) setDetailLoading(false);
      }
    };
    loadDetails();
    return () => {
      isMounted = false;
      controller.abort();
      document.removeEventListener('keydown', closeOnEscape);
      document.body.style.overflow = previousOverflow;
      if (activityButtonRef.current?.isConnected) activityButtonRef.current.focus();
    };
  }, [selectedId, navigate, onLogout]);

  const handleFilterChange = (setter, value) => {
    setter(value);
    setPage(1);
  };

  const resetFilters = () => {
    setTypeFilter('All');
    setStatusFilter('All');
    setSearch('');
    setPage(1);
  };

  const openActivity = (event, itemId) => {
    activityButtonRef.current = event.currentTarget;
    setSelectedItem(null);
    setSelectedId(itemId);
  };

  const statusCounts = stats.byStatus || {};
  const typeCounts = stats.byType || {};
  const hasActiveFilters = Boolean(search.trim() || typeFilter !== 'All' || statusFilter !== 'All');
  const firstVisible = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const lastVisible = Math.min(page * PAGE_SIZE, total);

  return (
    <div className="dashboard-shell admin-dashboard-shell">
      <Sidebar onLogout={onLogout} />
      <main className="dashboard-main admin-main lf-admin-page">
        <header className="dashboard-topbar">
          <div>
            <p className="eyebrow">Resident activity</p>
            <h2><FiPackage /> Lost &amp; Found</h2>
            <p className="lf-admin-sub">Review lost and found posts and their response history.</p>
          </div>
          <div className="topbar-actions">
            <button className="secondary-btn" onClick={() => { setRefreshing(true); setRefreshKey((value) => value + 1); }} disabled={refreshing}>
              <FiRefreshCcw className={refreshing ? 'lf-admin-spin' : ''} />
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
          </div>
        </header>

        <section className="lf-admin-stats" aria-label="Lost and found totals">
          <button
            className={`lf-admin-stat ${typeFilter === 'All' && statusFilter === 'All' ? 'selected' : ''}`}
            onClick={() => { setTypeFilter('All'); setStatusFilter('All'); setPage(1); }}
            aria-pressed={typeFilter === 'All' && statusFilter === 'All'}
          >
            <span>Total posts</span><strong>{stats.total || 0}</strong>
          </button>
          <button
            className={`lf-admin-stat ${typeFilter === 'All' && statusFilter === 'Open' ? 'selected' : ''}`}
            onClick={() => { setTypeFilter('All'); setStatusFilter('Open'); setPage(1); }}
            aria-pressed={typeFilter === 'All' && statusFilter === 'Open'}
          >
            <span>Open</span><strong className="open">{statusCounts.Open || 0}</strong>
          </button>
          <button
            className={`lf-admin-stat ${typeFilter === 'All' && statusFilter === 'Returned' ? 'selected' : ''}`}
            onClick={() => { setTypeFilter('All'); setStatusFilter('Returned'); setPage(1); }}
            aria-pressed={typeFilter === 'All' && statusFilter === 'Returned'}
          >
            <span>Returned</span><strong className="returned">{statusCounts.Returned || 0}</strong>
          </button>
          <button
            className={`lf-admin-stat ${typeFilter === 'All' && statusFilter === 'Closed' ? 'selected' : ''}`}
            onClick={() => { setTypeFilter('All'); setStatusFilter('Closed'); setPage(1); }}
            aria-pressed={typeFilter === 'All' && statusFilter === 'Closed'}
          >
            <span>Closed</span><strong>{statusCounts.Closed || 0}</strong>
          </button>
          <button
            className={`lf-admin-stat ${typeFilter === 'Lost' ? 'selected' : ''}`}
            onClick={() => { setTypeFilter('Lost'); setStatusFilter('All'); setPage(1); }}
            aria-pressed={typeFilter === 'Lost'}
          >
            <span>Lost reports</span><strong>{typeCounts.Lost || 0}</strong>
          </button>
          <button
            className={`lf-admin-stat ${typeFilter === 'Found' ? 'selected' : ''}`}
            onClick={() => { setTypeFilter('Found'); setStatusFilter('All'); setPage(1); }}
            aria-pressed={typeFilter === 'Found'}
          >
            <span>Found reports</span><strong>{typeCounts.Found || 0}</strong>
          </button>
        </section>

        <section className="panel-card lf-admin-panel">
          <div className="lf-admin-filters">
            <label className="lf-admin-search">
              <FiSearch />
              <input
                value={search}
                onChange={(event) => handleFilterChange(setSearch, event.target.value)}
                placeholder="Search item, location, or student"
                aria-label="Search Lost and Found posts"
              />
            </label>
            <select value={typeFilter} onChange={(event) => handleFilterChange(setTypeFilter, event.target.value)} aria-label="Filter by post type">
              <option value="All">All types</option>
              <option value="Lost">Lost</option>
              <option value="Found">Found</option>
            </select>
            <select value={statusFilter} onChange={(event) => handleFilterChange(setStatusFilter, event.target.value)} aria-label="Filter by status">
              <option value="All">All statuses</option>
              <option value="Open">Open</option>
              <option value="Returned">Returned</option>
              <option value="Closed">Closed</option>
            </select>
          </div>
          <div className="lf-admin-results">
            <p className="lf-admin-count" aria-live="polite">
              {loading ? 'Updating posts…' : `Showing ${firstVisible}-${lastVisible} of ${total} posts`}
            </p>
            {hasActiveFilters && (
              <button className="lf-admin-clear-filters" onClick={resetFilters}>Clear filters</button>
            )}
          </div>

          {loading ? (
            <p className="lf-admin-empty">Loading Lost &amp; Found activity…</p>
          ) : items.length === 0 ? (
            <div className="lf-admin-empty">
              <FiPackage />
              <strong>No posts found</strong>
              <span>{hasActiveFilters ? 'Try changing your search or filters.' : 'Lost and found posts will appear here.'}</span>
              {hasActiveFilters && <button className="secondary-btn" onClick={resetFilters}>Clear filters</button>}
            </div>
          ) : (
            <div className="lf-admin-list">
              {items.map((item) => (
                <article className="lf-admin-item" key={item.id}>
                  <div className="lf-admin-item-content">
                    <div className="lf-admin-item-heading">
                      <span className={`lf-admin-type ${item.type.toLowerCase()}`}>{item.type}</span>
                      <h3>{item.title}</h3>
                      <span className={`lf-admin-status ${item.status.toLowerCase()}`}>{item.status}</span>
                    </div>
                    <p className="lf-admin-category">{item.category}</p>
                    <p className="lf-admin-description">{item.description}</p>
                    <div className="lf-admin-meta">
                      <span><FiMapPin /> {item.location}</span>
                      <span><FiCalendar /> Occurred {formatDate(item.dateOccurred)}</span>
                      <span>Posted by {item.posterName}</span>
                      <span><FiClock /> Posted {formatDate(item.createdAt, true)}</span>
                    </div>
                  </div>
                  <div className="lf-admin-item-actions">
                    <span><FiMessageSquare /> {item.responseCount} response{item.responseCount === 1 ? '' : 's'}</span>
                    <button className="secondary-btn" onClick={(event) => openActivity(event, item.id)}>View activity</button>
                  </div>
                </article>
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="lf-admin-pagination">
              <button className="secondary-btn" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1 || loading}>Previous</button>
              <span>Page {page} of {totalPages}</span>
              <button className="secondary-btn" onClick={() => setPage((value) => Math.min(totalPages, value + 1))} disabled={page >= totalPages || loading}>Next</button>
            </div>
          )}
        </section>
      </main>

      {selectedId && (
        <div className="lf-admin-overlay" onClick={() => setSelectedId(null)}>
          <section
            className="lf-admin-modal"
            ref={dialogRef}
            tabIndex="-1"
            role="dialog"
            aria-modal="true"
            aria-labelledby="lf-admin-detail-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="lf-admin-modal-header">
              <div>
                <p className="eyebrow">Post activity</p>
                <h2 id="lf-admin-detail-title">{selectedItem?.title || 'Lost & Found post'}</h2>
              </div>
              <button className="lf-admin-close" onClick={() => setSelectedId(null)} aria-label="Close activity details"><FiX /></button>
            </header>
            {detailLoading ? (
              <p className="lf-admin-empty">Loading responses…</p>
            ) : selectedItem ? (
              <div className="lf-admin-modal-body">
                <div className="lf-admin-detail-summary">
                  <span className={`lf-admin-type ${selectedItem.type.toLowerCase()}`}>{selectedItem.type}</span>
                  <span className={`lf-admin-status ${selectedItem.status.toLowerCase()}`}>{selectedItem.status}</span>
                  <span>{selectedItem.category}</span>
                  <span><FiMapPin /> {selectedItem.location}</span>
                  <span>Posted by {selectedItem.posterName}</span>
                  <span><FiCalendar /> Occurred {formatDate(selectedItem.dateOccurred)}</span>
                  <span><FiClock /> Posted {formatDate(selectedItem.createdAt, true)}</span>
                </div>
                <p className="lf-admin-detail-description">{selectedItem.description}</p>
                {selectedItem.status === 'Returned' && (
                  <section className="lf-admin-return-details" aria-label="Return details">
                    <h3>Return details</h3>
                    <p>
                      <strong>Found by:</strong>{' '}
                      {selectedItem.type === 'Found'
                        ? selectedItem.posterName
                        : selectedItem.returnResponderName || 'Not linked to a response'}
                    </p>
                    <p>
                      <strong>Returned by:</strong>{' '}
                      {selectedItem.type === 'Found'
                        ? selectedItem.posterName
                        : selectedItem.returnResponderName || 'Not recorded'}
                    </p>
                    <p>
                      <strong>Returned to:</strong>{' '}
                      {selectedItem.type === 'Lost'
                        ? selectedItem.posterName
                        : selectedItem.returnResponderName || 'Not linked to a response'}
                    </p>
                    <p>
                      <strong>Confirmed by:</strong> {selectedItem.returnConfirmedByName || selectedItem.posterName}
                      {selectedItem.returnedAt && <> · {formatDate(selectedItem.returnedAt, true)}</>}
                    </p>
                  </section>
                )}
                <div className="lf-admin-response-heading">
                  <h3>Response history</h3>
                  <span>{selectedItem.responses.length} response{selectedItem.responses.length === 1 ? '' : 's'}</span>
                </div>
                {selectedItem.responses.length === 0 ? (
                  <p className="lf-admin-empty lf-admin-no-responses">No responses have been sent for this post yet.</p>
                ) : (
                  <div className="lf-admin-responses">
                    {selectedItem.responses.map((response) => (
                      <article className="lf-admin-response" key={response.id}>
                        <div>
                          <strong>{response.responderName}</strong>
                          <span className={`lf-admin-response-status ${response.status.toLowerCase()}`}>{response.status}</span>
                          {response.isReturnMatch && <span className="lf-admin-response-match">Return match</span>}
                        </div>
                        <p>{response.message}</p>
                        <time>{formatDate(response.createdAt, true)}</time>
                      </article>
                    ))}
                  </div>
                )}
                <p className="lf-admin-privacy-note">Private contact details are not shown in this activity view.</p>
              </div>
            ) : (
              <p className="lf-admin-empty">This post could not be loaded.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
