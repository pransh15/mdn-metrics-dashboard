// app/page.js
'use client';

import { useState, useEffect } from 'react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

export default function Dashboard() {
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [selectedRepo, setSelectedRepo] = useState('all');
  const [activeTab, setActiveTab] = useState('overview');

  useEffect(() => {
    fetchMetrics();
    const interval = setInterval(fetchMetrics, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  const fetchMetrics = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const response = await fetch('/metrics-data.json');
      
      if (response.ok) {
        const data = await response.json();
        const latestSnapshot = data.snapshots[data.snapshots.length - 1];
        
        const historical = data.snapshots.map(snapshot => ({
          week_start: snapshot.timestamp,
          repos: snapshot.repos.map(r => ({
            name: r.name,
            stars: r.stars,
            forks: r.forks,
            issues_opened: r.issues_opened_7d,
            prs_merged: r.prs_merged_7d,
            commits: r.commits_7d,
          }))
        }));
        
        setMetrics({
          org: latestSnapshot.org,
          repos: latestSnapshot.repos,
          historical: historical,
          contributors: latestSnapshot.contributors,
          timestamp: latestSnapshot.timestamp,
        });
        setLastUpdated(new Date());
      } else {
        const apiResponse = await fetch('/api/metrics');
        if (!apiResponse.ok) throw new Error('Failed to fetch metrics');
        
        const data = await apiResponse.json();
        setMetrics(data);
        setLastUpdated(new Date());
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (loading && !metrics) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-white text-xl">Loading MDN metrics...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-red-400 text-xl">Error: {error}</div>
      </div>
    );
  }

  const prepareChartData = () => {
    if (!metrics?.historical) return [];
    
    return metrics.historical.map(week => {
      const weekData = {
        week: new Date(week.week_start).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      };
      
      if (selectedRepo === 'all') {
        weekData.stars = week.repos.reduce((sum, r) => sum + r.stars, 0);
        weekData.forks = week.repos.reduce((sum, r) => sum + r.forks, 0);
        weekData.issues = week.repos.reduce((sum, r) => sum + r.issues_opened, 0);
        weekData.prs = week.repos.reduce((sum, r) => sum + r.prs_merged, 0);
        weekData.commits = week.repos.reduce((sum, r) => sum + r.commits, 0);
      } else {
        const repoData = week.repos.find(r => r.name === selectedRepo);
        if (repoData) {
          weekData.stars = repoData.stars;
          weekData.forks = repoData.forks;
          weekData.issues = repoData.issues_opened;
          weekData.prs = repoData.prs_merged;
          weekData.commits = repoData.commits;
        }
      }
      
      return weekData;
    });
  };

  const chartData = prepareChartData();

  const calculateOrgStats = () => {
    if (!metrics?.repos) return null;
    
    return {
      total_issues_opened_7d: metrics.repos.reduce((sum, r) => sum + (r.issues_opened_7d || 0), 0),
      total_issues_closed_7d: metrics.repos.reduce((sum, r) => sum + (r.issues_closed_7d || 0), 0),
      total_prs_opened_7d: metrics.repos.reduce((sum, r) => sum + (r.prs_opened_7d || 0), 0),
      total_prs_merged_7d: metrics.repos.reduce((sum, r) => sum + (r.prs_merged_7d || 0), 0),
      total_commits_7d: metrics.repos.reduce((sum, r) => sum + (r.commits_7d || 0), 0),
      total_contributors: metrics.repos.reduce((sum, r) => sum + (r.contributors || 0), 0),
      total_open_issues: metrics.repos.reduce((sum, r) => sum + (r.open_issues || 0), 0),
    };
  };

  const orgStats = calculateOrgStats();

  return (
    <div className="min-h-screen bg-gray-900 text-white p-8">
      <div className="max-w-7xl mx-auto">
        <div className="mb-8">
          <h1 className="text-4xl font-bold mb-2">MDN Community Metrics</h1>
          <p className="text-gray-400">Real-time GitHub metrics for MDN repositories (12-week history)</p>
          {lastUpdated && (
            <p className="text-sm text-gray-500 mt-2">Last updated: {lastUpdated.toLocaleString()}</p>
          )}
          <button
            onClick={fetchMetrics}
            disabled={loading}
            className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 rounded-lg transition"
          >
            {loading ? 'Loading...' : 'Refresh Data'}
          </button>
        </div>

        <div className="mb-6 border-b border-gray-700">
          <div className="flex gap-4 overflow-x-auto">
            <TabButton active={activeTab === 'overview'} onClick={() => setActiveTab('overview')}>
              Repository Overview
            </TabButton>
            <TabButton active={activeTab === 'org'} onClick={() => setActiveTab('org')}>
              Organization Activity
            </TabButton>
            <TabButton active={activeTab === 'contributors'} onClick={() => setActiveTab('contributors')}>
              🏆 Contributors
            </TabButton>
            <TabButton active={activeTab === 'new-contributors'} onClick={() => setActiveTab('new-contributors')}>
              ✨ New Contributors
            </TabButton>
          </div>
        </div>

        {activeTab === 'overview' && (
          <>
            {metrics?.org && (
              <div className="mb-8 bg-gray-800 rounded-lg p-6">
                <h2 className="text-2xl font-semibold mb-4">Organization Overview</h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <StatCard label="Public Repos" value={metrics.org.public_repos} />
                  <StatCard label="Followers" value={metrics.org.followers} />
                  <StatCard label="Total Stars" value={metrics.org.total_stars} />
                  <StatCard label="Total Forks" value={metrics.org.total_forks} />
                </div>
              </div>
            )}

            {chartData.length > 0 && (
              <div className="mb-8 bg-gray-800 rounded-lg p-6">
                <div className="flex justify-between items-center mb-6">
                  <h2 className="text-2xl font-semibold">12-Week Trends</h2>
                  <select
                    value={selectedRepo}
                    onChange={(e) => setSelectedRepo(e.target.value)}
                    className="bg-gray-700 text-white px-4 py-2 rounded-lg border border-gray-600 focus:outline-none focus:border-blue-500"
                  >
                    <option value="all">All Repos Combined</option>
                    {metrics?.repos?.map(repo => (
                      <option key={repo.name} value={repo.name}>{repo.name}</option>
                    ))}
                  </select>
                </div>

                <div className="mb-8">
                  <h3 className="text-lg font-semibold mb-4 text-gray-300">⭐ Stars & Forks Growth</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                      <XAxis dataKey="week" stroke="#9CA3AF" />
                      <YAxis stroke="#9CA3AF" />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '0.5rem' }}
                        labelStyle={{ color: '#F3F4F6' }}
                      />
                      <Legend />
                      <Line type="monotone" dataKey="stars" stroke="#FBBF24" strokeWidth={2} name="Stars" />
                      <Line type="monotone" dataKey="forks" stroke="#60A5FA" strokeWidth={2} name="Forks" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                <div className="mb-8">
                  <h3 className="text-lg font-semibold mb-4 text-gray-300">📊 Weekly Activity</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                      <XAxis dataKey="week" stroke="#9CA3AF" />
                      <YAxis stroke="#9CA3AF" />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '0.5rem' }}
                        labelStyle={{ color: '#F3F4F6' }}
                      />
                      <Legend />
                      <Bar dataKey="issues" fill="#F59E0B" name="Issues Opened" />
                      <Bar dataKey="prs" fill="#8B5CF6" name="PRs Merged" />
                      <Bar dataKey="commits" fill="#10B981" name="Commits" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {metrics?.repos?.map((repo) => (
                <RepoCard key={repo.name} repo={repo} />
              ))}
            </div>
          </>
        )}

        {activeTab === 'org' && orgStats && (
          <>
            <div className="mb-8 bg-gray-800 rounded-lg p-6">
              <h2 className="text-2xl font-semibold mb-4">Organization-Wide Activity (Last 7 Days)</h2>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                <StatCard label="Issues Opened" value={orgStats.total_issues_opened_7d} color="yellow" />
                <StatCard label="Issues Closed" value={orgStats.total_issues_closed_7d} color="green" />
                <StatCard label="PRs Opened" value={orgStats.total_prs_opened_7d} color="blue" />
                <StatCard label="PRs Merged" value={orgStats.total_prs_merged_7d} color="purple" />
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <StatCard label="Total Commits" value={orgStats.total_commits_7d} color="green" />
                <StatCard label="Total Contributors" value={orgStats.total_contributors} color="blue" />
                <StatCard label="Open Issues" value={orgStats.total_open_issues} color="orange" />
              </div>
            </div>

            {chartData.length > 0 && (
              <div className="mb-8 bg-gray-800 rounded-lg p-6">
                <h2 className="text-2xl font-semibold mb-6">Organization-Wide 12-Week Trends</h2>

                <div className="mb-8">
                  <h3 className="text-lg font-semibold mb-4 text-gray-300">⭐ Total Stars & Forks Growth</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                      <XAxis dataKey="week" stroke="#9CA3AF" />
                      <YAxis stroke="#9CA3AF" />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '0.5rem' }}
                        labelStyle={{ color: '#F3F4F6' }}
                      />
                      <Legend />
                      <Line type="monotone" dataKey="stars" stroke="#FBBF24" strokeWidth={3} name="Total Stars" />
                      <Line type="monotone" dataKey="forks" stroke="#60A5FA" strokeWidth={3} name="Total Forks" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                <div className="mb-8">
                  <h3 className="text-lg font-semibold mb-4 text-gray-300">📊 Combined Weekly Activity</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                      <XAxis dataKey="week" stroke="#9CA3AF" />
                      <YAxis stroke="#9CA3AF" />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '0.5rem' }}
                        labelStyle={{ color: '#F3F4F6' }}
                      />
                      <Legend />
                      <Bar dataKey="issues" fill="#F59E0B" name="Issues Opened" />
                      <Bar dataKey="prs" fill="#8B5CF6" name="PRs Merged" />
                      <Bar dataKey="commits" fill="#10B981" name="Commits" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="mb-8">
                  <h3 className="text-lg font-semibold mb-4 text-gray-300">💻 Commit Activity Trend</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                      <XAxis dataKey="week" stroke="#9CA3AF" />
                      <YAxis stroke="#9CA3AF" />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '0.5rem' }}
                        labelStyle={{ color: '#F3F4F6' }}
                      />
                      <Legend />
                      <Line type="monotone" dataKey="commits" stroke="#10B981" strokeWidth={3} name="Total Commits" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            <div className="bg-gray-800 rounded-lg p-6">
              <h2 className="text-2xl font-semibold mb-4">Repository Breakdown (Last 7 Days)</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-gray-700">
                      <th className="pb-3 pr-4 text-gray-400 font-semibold">Repository</th>
                      <th className="pb-3 px-4 text-gray-400 font-semibold text-center">Issues Opened</th>
                      <th className="pb-3 px-4 text-gray-400 font-semibold text-center">Issues Closed</th>
                      <th className="pb-3 px-4 text-gray-400 font-semibold text-center">PRs Opened</th>
                      <th className="pb-3 px-4 text-gray-400 font-semibold text-center">PRs Merged</th>
                      <th className="pb-3 px-4 text-gray-400 font-semibold text-center">Commits</th>
                      <th className="pb-3 pl-4 text-gray-400 font-semibold text-center">Contributors</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metrics?.repos?.map((repo, index) => (
                      <tr key={repo.name} className={index !== metrics.repos.length - 1 ? 'border-b border-gray-700' : ''}>
                        <td className="py-3 pr-4">
                          <a
                            href={`https://github.com/mdn/${repo.name}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-400 hover:text-blue-300 font-semibold"
                          >
                            {repo.name}
                          </a>
                        </td>
                        <td className="py-3 px-4 text-center text-yellow-400 font-semibold">{repo.issues_opened_7d || 0}</td>
                        <td className="py-3 px-4 text-center text-green-400 font-semibold">{repo.issues_closed_7d || 0}</td>
                        <td className="py-3 px-4 text-center text-blue-400 font-semibold">{repo.prs_opened_7d || 0}</td>
                        <td className="py-3 px-4 text-center text-purple-400 font-semibold">{repo.prs_merged_7d || 0}</td>
                        <td className="py-3 px-4 text-center text-green-400 font-semibold">{repo.commits_7d || 0}</td>
                        <td className="py-3 pl-4 text-center font-semibold">{repo.contributors || 0}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-gray-600 font-bold">
                      <td className="pt-3 pr-4">Total</td>
                      <td className="pt-3 px-4 text-center text-yellow-400">{orgStats.total_issues_opened_7d}</td>
                      <td className="pt-3 px-4 text-center text-green-400">{orgStats.total_issues_closed_7d}</td>
                      <td className="pt-3 px-4 text-center text-blue-400">{orgStats.total_prs_opened_7d}</td>
                      <td className="pt-3 px-4 text-center text-purple-400">{orgStats.total_prs_merged_7d}</td>
                      <td className="pt-3 px-4 text-center text-green-400">{orgStats.total_commits_7d}</td>
                      <td className="pt-3 pl-4 text-center">{orgStats.total_contributors}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </>
        )}

        {activeTab === 'contributors' && metrics?.contributors && (
          <div className="bg-gray-800 rounded-lg p-6">
            <div className="mb-6">
              <h2 className="text-2xl font-semibold mb-2">🏆 Contributor Leaderboard</h2>
              <p className="text-gray-400">Top contributors by activity in the last 7 days</p>
              <p className="text-sm text-gray-500 mt-2">
                Total Active Contributors: {metrics.contributors.total}
              </p>
            </div>

            <div className="grid gap-4">
              {metrics.contributors.leaderboard.map((contributor, index) => (
                <div
                  key={contributor.username}
                  className="bg-gray-700 rounded-lg p-4 hover:bg-gray-650 transition"
                >
                  <div className="flex items-start gap-4">
                    <div className="flex-shrink-0">
                      <div className={`text-2xl font-bold ${
                        index === 0 ? 'text-yellow-400' :
                        index === 1 ? 'text-gray-300' :
                        index === 2 ? 'text-orange-400' :
                        'text-gray-500'
                      }`}>
                        #{index + 1}
                      </div>
                    </div>

                    <div className="flex items-start gap-4 flex-1">
                      <img
                        src={contributor.avatar}
                        alt={contributor.username}
                        className="w-12 h-12 rounded-full"
                      />
                      
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-2">
                          <a
                            href={contributor.profile}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-lg font-semibold text-blue-400 hover:text-blue-300"
                          >
                            {contributor.username}
                          </a>
                          <span className="px-2 py-0.5 bg-purple-900 text-purple-200 rounded text-xs font-semibold">
                            Score: {contributor.activityScore}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-3 text-sm mb-3">
                          <span className="text-green-400">
                            💻 {contributor.commits} commit{contributor.commits !== 1 ? 's' : ''}
                          </span>
                          <span className="text-purple-400">
                            🔀 {contributor.prs} PR{contributor.prs !== 1 ? 's' : ''}
                          </span>
                          <span className="text-yellow-400">
                            🐛 {contributor.issues} issue{contributor.issues !== 1 ? 's' : ''}
                          </span>
                          <span className="text-gray-400">
                            📦 {contributor.repos.length} repo{contributor.repos.length !== 1 ? 's' : ''}
                          </span>
                        </div>

                        {contributor.activityDetails && contributor.activityDetails.length > 0 && (
                          <div className="mt-3 pt-3 border-t border-gray-600">
                            <div className="text-xs text-gray-400 mb-2">Latest Activity:</div>
                            <div className="space-y-1">
                              {contributor.activityDetails.slice(0, 3).map((activity, i) => (
                                <div key={i} className="text-sm">
                                  <a
                                    href={activity.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-blue-400 hover:text-blue-300 flex items-start gap-2"
                                  >
                                    <span className="flex-shrink-0">
                                      {activity.type === 'commit' ? '💻' :
                                       activity.type === 'pr' ? '🔀' : '🐛'}
                                    </span>
                                    <span className="flex-1 truncate">
                                      <span className="text-gray-300 font-mono text-xs">{activity.repo}</span>
                                      {': '}
                                      {activity.title || activity.message}
                                    </span>
                                  </a>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'new-contributors' && metrics?.contributors && (
          <div className="bg-gray-800 rounded-lg p-6">
            <div className="mb-6">
              <h2 className="text-2xl font-semibold mb-2">✨ New Contributors</h2>
              <p className="text-gray-400">Contributors who were active in the last 7 days</p>
              <p className="text-sm text-gray-500 mt-2">
                Total: {metrics.contributors.newContributors.length} new contributor{metrics.contributors.newContributors.length !== 1 ? 's' : ''}
              </p>
            </div>

            {metrics.contributors.newContributors.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                <div className="text-4xl mb-4">👋</div>
                <div className="text-lg">No new contributors in the last 7 days</div>
                <div className="text-sm mt-2">Check back next week!</div>
              </div>
            ) : (
              <div className="grid md:grid-cols-2 gap-4">
                {metrics.contributors.newContributors.map((contributor) => (
                  <div
                    key={contributor.username}
                    className="bg-gradient-to-br from-purple-900/30 to-blue-900/30 border border-purple-700/50 rounded-lg p-4 hover:border-purple-500/50 transition"
                  >
                    <div className="flex items-start gap-4">
                      <img
                        src={contributor.avatar}
                        alt={contributor.username}
                        className="w-16 h-16 rounded-full border-2 border-purple-500"
                      />
                      
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-2">
                          <a
                            href={contributor.profile}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-lg font-semibold text-blue-300 hover:text-blue-200"
                          >
                            {contributor.username}
                          </a>
                          <span className="px-2 py-0.5 bg-green-900 text-green-200 rounded text-xs font-semibold">
                            NEW
                          </span>
                        </div>

                        <div className="text-xs text-gray-400 mb-2">
                          First activity: {new Date(contributor.latestActivity).toLocaleDateString()}
                        </div>

                        <div className="flex flex-wrap gap-2 text-xs mb-3">
                          {contributor.commits > 0 && (
                            <span className="px-2 py-1 bg-green-900 text-green-200 rounded">
                              💻 {contributor.commits} commit{contributor.commits !== 1 ? 's' : ''}
                            </span>
                          )}
                          {contributor.prs > 0 && (
                            <span className="px-2 py-1 bg-purple-900 text-purple-200 rounded">
                              🔀 {contributor.prs} PR{contributor.prs !== 1 ? 's' : ''}
                            </span>
                          )}
                          {contributor.issues > 0 && (
                            <span className="px-2 py-1 bg-yellow-900 text-yellow-200 rounded">
                              🐛 {contributor.issues} issue{contributor.issues !== 1 ? 's' : ''}
                            </span>
                          )}
                        </div>

                        <div className="text-xs text-gray-400">
                          Contributed to: <span className="text-blue-300 font-mono">{contributor.repos.join(', ')}</span>
                        </div>

                        {contributor.activityDetails && contributor.activityDetails.length > 0 && (
                          <div className="mt-3 pt-3 border-t border-gray-600">
                            <div className="text-xs text-gray-400 mb-1">Latest:</div>
                            <a
                              href={contributor.activityDetails[0].url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sm text-blue-300 hover:text-blue-200 flex items-start gap-2"
                            >
                              <span>
                                {contributor.activityDetails[0].type === 'commit' ? '💻' :
                                 contributor.activityDetails[0].type === 'pr' ? '🔀' : '🐛'}
                              </span>
                              <span className="flex-1 truncate">
                                {contributor.activityDetails[0].title || contributor.activityDetails[0].message}
                              </span>
                            </a>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function TabButton({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={`pb-3 px-2 font-semibold transition whitespace-nowrap ${
        active
          ? 'text-blue-400 border-b-2 border-blue-400'
          : 'text-gray-400 hover:text-gray-200'
      }`}
    >
      {children}
    </button>
  );
}

function StatCard({ label, value, color }) {
  const colorClasses = {
    yellow: 'bg-yellow-900 border-yellow-700',
    green: 'bg-green-900 border-green-700',
    blue: 'bg-blue-900 border-blue-700',
    purple: 'bg-purple-900 border-purple-700',
    orange: 'bg-orange-900 border-orange-700',
  };

  const baseClass = color ? colorClasses[color] : 'bg-gray-700';
  
  return (
    <div className={`${baseClass} rounded-lg p-4 border-2`}>
      <div className="text-gray-300 text-sm mb-1">{label}</div>
      <div className="text-2xl font-bold">{value?.toLocaleString() || 0}</div>
    </div>
  );
}

function RepoCard({ repo }) {
  return (
    <div className="bg-gray-800 rounded-lg p-6 hover:bg-gray-750 transition">
      <div className="flex items-start justify-between mb-4">
        <div>
          <h3 className="text-xl font-semibold mb-1">
            <a
              href={`https://github.com/mdn/${repo.name}`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-blue-400 transition"
            >
              {repo.name}
            </a>
          </h3>
          <p className="text-gray-400 text-sm">{repo.description || 'No description'}</p>
        </div>
        {repo.language && (
          <span className="px-3 py-1 bg-blue-600 rounded-full text-sm">
            {repo.language}
          </span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-4 mb-4">
        <div>
          <div className="text-gray-400 text-xs mb-1">⭐ Stars</div>
          <div className="text-lg font-semibold">{repo.stars?.toLocaleString()}</div>
        </div>
        <div>
          <div className="text-gray-400 text-xs mb-1">🍴 Forks</div>
          <div className="text-lg font-semibold">{repo.forks?.toLocaleString()}</div>
        </div>
        <div>
          <div className="text-gray-400 text-xs mb-1">👁️ Watchers</div>
          <div className="text-lg font-semibold">{repo.watchers?.toLocaleString()}</div>
        </div>
      </div>

      <div className="border-t border-gray-700 pt-4">
        <div className="text-sm text-gray-400 mb-2">Last 7 days</div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Metric label="Issues Opened" value={repo.issues_opened_7d} color="yellow" />
          <Metric label="Issues Closed" value={repo.issues_closed_7d} color="green" />
          <Metric label="PRs Opened" value={repo.prs_opened_7d} color="blue" />
          <Metric label="PRs Merged" value={repo.prs_merged_7d} color="purple" />
        </div>
      </div>

      <div className="mt-4 pt-4 border-t border-gray-700 grid grid-cols-2 gap-2 text-sm">
        <div>
          <span className="text-gray-400">Contributors:</span>{' '}
          <span className="font-semibold">{repo.contributors}</span>
        </div>
        <div>
          <span className="text-gray-400">Open Issues:</span>{' '}
          <span className="font-semibold">{repo.open_issues}</span>
        </div>
        <div>
          <span className="text-gray-400">Commits (7d):</span>{' '}
          <span className="font-semibold">{repo.commits_7d}</span>
        </div>
        <div>
          <span className="text-gray-400">License:</span>{' '}
          <span className="font-semibold">{repo.license || 'None'}</span>
        </div>
      </div>

      {repo.latest_release && repo.latest_release !== 'None' && (
        <div className="mt-4 pt-4 border-t border-gray-700">
          <div className="text-xs text-gray-400">Latest Release</div>
          <div className="text-sm font-semibold">{repo.latest_release}</div>
          {repo.release_date && (
            <div className="text-xs text-gray-500">{repo.release_date}</div>
          )}
        </div>
      )}
    </div>
  );
}

function Metric({ label, value, color }) {
  const colors = {
    yellow: 'bg-yellow-900 text-yellow-200',
    green: 'bg-green-900 text-green-200',
    blue: 'bg-blue-900 text-blue-200',
    purple: 'bg-purple-900 text-purple-200',
  };

  return (
    <div className={`${colors[color]} rounded px-2 py-1`}>
      <div className="text-xs opacity-80">{label}</div>
      <div className="text-lg font-bold">{value || 0}</div>
    </div>
  );
}