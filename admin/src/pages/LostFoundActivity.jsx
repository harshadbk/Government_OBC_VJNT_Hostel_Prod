import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiCalendar, FiMapPin, FiMessageSquare, FiPackage, FiRefreshCcw, FiSearch, FiX } from 'react-icons/fi';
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
      if (refreshKey > 0) setRefreshing(true);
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
    };
  }, [selectedId, navigate, onLogout]);

  const handleFilterChange = (setter, value) => {
    setter(value);
    setPage(1);
  };

  const statusCounts = stats.byStatus || {};
  const typeCounts = stats.byType || {};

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
            <button className="secondary-btn" onClick={() => setRefreshKey((value) => value + 1)} disabled={refreshing}>
              <FiRefreshCcw className={refreshing ? 'lf-admin-spin' : ''} />
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
          </div>
        </header>

        <section className="lf-admin-stats" aria-label="Lost and found totals">
          <article><span>Total posts</span><strong>{stats.total || 0}</strong></article>
          <article><span>Open</span><strong className="open">{statusCounts.Open || 0}</strong></article>
          <article><span>Returned</span><strong className="returned">{statusCounts.Returned || 0}</strong></article>
          <article><span>Closed</span><strong>{statusCounts.Closed || 0}</strong></article>
          <article><span>Lost / Found</span><strong>{typeCounts.Lost || 0} / {typeCounts.Found || 0}</strong></article>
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
          <p className="lf-admin-count">Showing {items.length} of {total} posts</p>

          {loading ? (
            <p className="lf-admin-empty">Loading Lost &amp; Found activity…</p>
          ) : items.length === 0 ? (
            <p className="lf-admin-empty">No posts match these filters.</p>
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
                      <span><FiCalendar /> {formatDate(item.dateOccurred)}</span>
                      <span>Posted by {item.posterName}</span>
                      <span>{formatDate(item.createdAt, true)}</span>
                    </div>
                  </div>
                  <div className="lf-admin-item-actions">
                    <span><FiMessageSquare /> {item.responseCount} response{item.responseCount === 1 ? '' : 's'}</span>
                    <button className="secondary-btn" onClick={() => setSelectedId(item.id)}>View activity</button>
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
          <section className="lf-admin-modal" role="dialog" aria-modal="true" aria-labelledby="lf-admin-detail-title" onClick={(event) => event.stopPropagation()}>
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
                </div>
                <p className="lf-admin-detail-description">{selectedItem.description}</p>
                <h3>Responses ({selectedItem.responses.length})</h3>
                {selectedItem.responses.length === 0 ? (
                  <p className="lf-admin-empty">No responses have been sent for this post.</p>
                ) : (
                  <div className="lf-admin-responses">
                    {selectedItem.responses.map((response) => (
                      <article className="lf-admin-response" key={response.id}>
                        <div>
                          <strong>{response.responderName}</strong>
                          <span className={`lf-admin-response-status ${response.status.toLowerCase()}`}>{response.status}</span>
                        </div>
                        <p>{response.message}</p>
                        <time>{formatDate(response.createdAt, true)}</time>
                      </article>
                    ))}
                  </div>
                )}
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
