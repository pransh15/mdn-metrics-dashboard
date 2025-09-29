// app/api/metrics/route.js
import { NextResponse } from 'next/server';

const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
const GITHUB_ORG = 'mdn';
const REPOS = ['content', 'fred', 'yari', 'browser-compat-data'];

async function githubRequest(endpoint) {
  const response = await fetch(`https://api.github.com${endpoint}`, {
    headers: {
      'Authorization': `token ${GITHUB_TOKEN}`,
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'MDN-Metrics-Dashboard',
    },
    next: { revalidate: 300 }, // Cache for 5 minutes
  });

  if (!response.ok) {
    throw new Error(`GitHub API error: ${response.status}`);
  }

  return response.json();
}

async function getHistoricalMetrics(repoName, weekStart) {
  try {
    // Get repo data at that point (stars and forks are cumulative)
    const repoData = await githubRequest(`/repos/${GITHUB_ORG}/${repoName}`);
    
    // Get issues for that week
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);
    
    const issues = await githubRequest(
      `/repos/${GITHUB_ORG}/${repoName}/issues?state=all&since=${weekStart.toISOString()}&per_page=100`
    );
    
    let issuesOpened = 0;
    let prsMerged = 0;
    
    issues.forEach((issue) => {
      const createdDate = new Date(issue.created_at);
      const closedDate = issue.closed_at ? new Date(issue.closed_at) : null;
      
      if (createdDate >= weekStart && createdDate < weekEnd) {
        if (!issue.pull_request) {
          issuesOpened++;
        }
      }
      
      if (issue.pull_request && closedDate && closedDate >= weekStart && closedDate < weekEnd) {
        prsMerged++;
      }
    });
    
    // Get commits for that week
    const commits = await githubRequest(
      `/repos/${GITHUB_ORG}/${repoName}/commits?since=${weekStart.toISOString()}&until=${weekEnd.toISOString()}&per_page=100`
    );
    
    return {
      name: repoName,
      stars: repoData.stargazers_count,
      forks: repoData.forks_count,
      issues_opened: issuesOpened,
      prs_merged: prsMerged,
      commits: commits.length,
    };
  } catch (error) {
    console.error(`Error fetching historical metrics for ${repoName}:`, error);
    return {
      name: repoName,
      stars: 0,
      forks: 0,
      issues_opened: 0,
      prs_merged: 0,
      commits: 0,
    };
  }
}

async function getRepoMetrics(repoName) {
  const oneWeekAgo = new Date();
  oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

  try {
    // Get basic repo info
    const repoData = await githubRequest(`/repos/${GITHUB_ORG}/${repoName}`);

    // Get contributors
    const contributors = await githubRequest(`/repos/${GITHUB_ORG}/${repoName}/contributors?per_page=100`);

    // Get recent issues and PRs
    const issues = await githubRequest(
      `/repos/${GITHUB_ORG}/${repoName}/issues?state=all&since=${oneWeekAgo.toISOString()}&per_page=100`
    );

    // Get recent commits with author info
    const commits = await githubRequest(
      `/repos/${GITHUB_ORG}/${repoName}/commits?since=${oneWeekAgo.toISOString()}&per_page=100`
    );

    // Build contributor activity map
    const contributorActivity = new Map();

    // Track commits
    commits.forEach(commit => {
      const author = commit.author?.login;
      if (!author) return;
      
      if (!contributorActivity.has(author)) {
        contributorActivity.set(author, {
          username: author,
          avatar: commit.author.avatar_url,
          profile: commit.author.html_url,
          commits: 0,
          issues: 0,
          prs: 0,
          repos: new Set(),
          latestActivity: commit.commit.author.date,
          activityDetails: []
        });
      }
      
      const activity = contributorActivity.get(author);
      activity.commits++;
      activity.repos.add(repoName);
      activity.activityDetails.push({
        type: 'commit',
        repo: repoName,
        message: commit.commit.message.split('\n')[0],
        url: commit.html_url,
        date: commit.commit.author.date
      });
    });

    // Track issues and PRs
    issues.forEach(issue => {
      const author = issue.user?.login;
      if (!author) return;
      
      if (!contributorActivity.has(author)) {
        contributorActivity.set(author, {
          username: author,
          avatar: issue.user.avatar_url,
          profile: issue.user.html_url,
          commits: 0,
          issues: 0,
          prs: 0,
          repos: new Set(),
          latestActivity: issue.created_at,
          activityDetails: []
        });
      }
      
      const activity = contributorActivity.get(author);
      const createdDate = new Date(issue.created_at);
      
      if (createdDate >= oneWeekAgo) {
        if (issue.pull_request) {
          activity.prs++;
          activity.activityDetails.push({
            type: 'pr',
            repo: repoName,
            title: issue.title,
            url: issue.html_url,
            date: issue.created_at,
            state: issue.state
          });
        } else {
          activity.issues++;
          activity.activityDetails.push({
            type: 'issue',
            repo: repoName,
            title: issue.title,
            url: issue.html_url,
            date: issue.created_at,
            state: issue.state
          });
        }
        
        if (new Date(issue.created_at) > new Date(activity.latestActivity)) {
          activity.latestActivity = issue.created_at;
        }
      }
    });

    // Count metrics for repo summary
    let issuesOpened = 0;
    let issuesClosed = 0;
    let prsOpened = 0;
    let prsMerged = 0;

    issues.forEach((issue) => {
      const createdDate = new Date(issue.created_at);
      const closedDate = issue.closed_at ? new Date(issue.closed_at) : null;

      if (issue.pull_request) {
        if (createdDate >= oneWeekAgo) prsOpened++;
        if (closedDate && closedDate >= oneWeekAgo) prsMerged++;
      } else {
        if (createdDate >= oneWeekAgo) issuesOpened++;
        if (closedDate && closedDate >= oneWeekAgo) issuesClosed++;
      }
    });

    // Get latest release
    let latestRelease = 'None';
    let releaseDate = null;
    try {
      const releases = await githubRequest(`/repos/${GITHUB_ORG}/${repoName}/releases?per_page=1`);
      if (releases.length > 0) {
        latestRelease = releases[0].name || releases[0].tag_name;
        releaseDate = new Date(releases[0].published_at).toLocaleDateString();
      }
    } catch (e) {
      // No releases
    }

    return {
      name: repoName,
      description: repoData.description,
      stars: repoData.stargazers_count,
      forks: repoData.forks_count,
      watchers: repoData.watchers_count,
      open_issues: repoData.open_issues_count,
      size: repoData.size,
      issues_opened_7d: issuesOpened,
      issues_closed_7d: issuesClosed,
      prs_opened_7d: prsOpened,
      prs_merged_7d: prsMerged,
      contributors: contributors.length,
      commits_7d: commits.length,
      latest_release: latestRelease,
      release_date: releaseDate,
      language: repoData.language,
      license: repoData.license?.name || 'None',
      created_at: repoData.created_at,
      updated_at: repoData.updated_at,
      contributorActivity: Array.from(contributorActivity.values()),
    };
  } catch (error) {
    console.error(`Error fetching metrics for ${repoName}:`, error);
    return {
      name: repoName,
      error: error.message,
    };
  }
}

export async function GET() {
  try {
    if (!GITHUB_TOKEN) {
      return NextResponse.json(
        { error: 'GITHUB_TOKEN not configured' },
        { status: 500 }
      );
    }

    // Get org info
    const orgData = await githubRequest(`/orgs/${GITHUB_ORG}`);
    
    // Get all repos to calculate totals
    const allRepos = await githubRequest(`/orgs/${GITHUB_ORG}/repos?per_page=100`);
    
    const totalStars = allRepos.reduce((sum, repo) => sum + (repo.stargazers_count || 0), 0);
    const totalForks = allRepos.reduce((sum, repo) => sum + (repo.forks_count || 0), 0);

    // Get metrics for each target repo in parallel
    const repoMetrics = await Promise.all(
      REPOS.map((repo) => getRepoMetrics(repo))
    );

    // Aggregate contributor activity across all repos
    const allContributors = new Map();
    
    repoMetrics.forEach(repo => {
      if (repo.contributorActivity) {
        repo.contributorActivity.forEach(contributor => {
          if (!allContributors.has(contributor.username)) {
            allContributors.set(contributor.username, {
              username: contributor.username,
              avatar: contributor.avatar,
              profile: contributor.profile,
              commits: 0,
              issues: 0,
              prs: 0,
              repos: new Set(),
              latestActivity: contributor.latestActivity,
              activityDetails: []
            });
          }
          
          const agg = allContributors.get(contributor.username);
          agg.commits += contributor.commits;
          agg.issues += contributor.issues;
          agg.prs += contributor.prs;
          contributor.repos.forEach(r => agg.repos.add(r));
          agg.activityDetails.push(...contributor.activityDetails);
          
          if (new Date(contributor.latestActivity) > new Date(agg.latestActivity)) {
            agg.latestActivity = contributor.latestActivity;
          }
        });
      }
    });

    // Convert to array and calculate scores
    const contributorLeaderboard = Array.from(allContributors.values()).map(c => ({
      ...c,
      repos: Array.from(c.repos),
      totalActivity: c.commits + c.issues + c.prs,
      activityScore: (c.commits * 3) + (c.prs * 5) + (c.issues * 2), // Weighted score
      activityDetails: c.activityDetails.sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5) // Keep only 5 most recent
    })).sort((a, b) => b.activityScore - a.activityScore);

    // Identify new contributors (first activity in last 7 days)
    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
    
    // Get all-time contributors for comparison
    const allTimeContributors = new Set();
    for (const repo of REPOS) {
      try {
        const contributors = await githubRequest(`/repos/${GITHUB_ORG}/${repo}/contributors?per_page=100`);
        contributors.forEach(c => allTimeContributors.add(c.login));
      } catch (e) {
        console.error(`Error fetching all-time contributors for ${repo}`);
      }
    }

    // Filter to new contributors (active in last 7 days)
    const newContributors = contributorLeaderboard.filter(c => {
      const activityDate = new Date(c.latestActivity);
      return activityDate >= oneWeekAgo;
    }).slice(0, 50); // Limit to top 50 new contributors

    // Generate 12 weeks of historical data
    const historical = [];
    const now = new Date();
    
    for (let i = 11; i >= 0; i--) {
      const weekStart = new Date(now);
      weekStart.setDate(weekStart.getDate() - (i * 7));
      weekStart.setHours(0, 0, 0, 0);
      
      // Fetch historical metrics for all repos for this week
      const weekRepoMetrics = await Promise.all(
        REPOS.map((repo) => getHistoricalMetrics(repo, weekStart))
      );
      
      historical.push({
        week_start: weekStart.toISOString(),
        repos: weekRepoMetrics,
      });
      
      // Add delay to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 500));
    }

    return NextResponse.json({
      org: {
        name: orgData.name,
        description: orgData.description,
        public_repos: orgData.public_repos,
        followers: orgData.followers,
        total_stars: totalStars,
        total_forks: totalForks,
      },
      repos: repoMetrics,
      historical: historical,
      contributors: {
        leaderboard: contributorLeaderboard.slice(0, 100), // Top 100
        newContributors: newContributors,
        total: allContributors.size
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Error fetching metrics:', error);
    return NextResponse.json(
      { error: 'Failed to fetch metrics', details: error.message },
      { status: 500 }
    );
  }
}