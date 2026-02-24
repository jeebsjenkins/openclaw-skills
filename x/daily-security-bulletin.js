#!/usr/bin/env node

/**
 * Daily Security Bulletin
 * Searches X for security-related topics and emails summary
 */

const { searchMultiple, formatAsHTML } = require('./search.js');
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);
const fs = require('fs');
const path = require('path');

// Security search queries - focused, with engagement filter
// Using min_faves:50 to only get posts with traction (reduces noise)
const SECURITY_QUERIES = [
  // Critical security news (high engagement only)
  '(CVE OR zero-day OR "critical vulnerability") min_faves:50 -filter:retweets',
  
  // npm/node ecosystem
  '(npm OR nodejs) (security OR vulnerability OR CVE) min_faves:30 -filter:retweets',
  
  // Supply chain attacks
  '"supply chain" (attack OR security OR malicious) min_faves:30 -filter:retweets',
  
  // OpenClaw specific (no engagement filter - we want all mentions)
  'openclaw'
];

/**
 * Digest tweets into categorized summaries
 */
function digestTweets(results) {
  const digest = {
    critical: [],
    npm: [],
    nodejs: [],
    openclaw: [],
    other: []
  };
  
  for (const [query, tweets] of Object.entries(results)) {
    if (tweets.error || !Array.isArray(tweets)) continue;
    
    for (const tweet of tweets) {
      const text = tweet.text.toLowerCase();
      
      // Categorize
      if (text.includes('openclaw')) {
        digest.openclaw.push(tweet);
      } else if (text.includes('zero-day') || text.includes('critical')) {
        digest.critical.push(tweet);
      } else if (text.includes('npm')) {
        digest.npm.push(tweet);
      } else if (text.includes('node.js') || text.includes('nodejs')) {
        digest.nodejs.push(tweet);
      } else {
        digest.other.push(tweet);
      }
    }
  }
  
  // Deduplicate by tweet ID
  for (const category of Object.keys(digest)) {
    const seen = new Set();
    digest[category] = digest[category].filter(t => {
      if (seen.has(t.id)) return false;
      seen.add(t.id);
      return true;
    });
  }
  
  return digest;
}

/**
 * Format digest as HTML bulletin
 */
function formatDigestHTML(digest) {
  let html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 800px; margin: 0 auto; padding: 20px; background: #f5f5f5; }
    .container { background: white; padding: 30px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
    h1 { color: #dc3545; border-bottom: 3px solid #dc3545; padding-bottom: 10px; }
    h2 { color: #333; margin-top: 25px; padding: 8px 12px; background: #f8f9fa; border-left: 4px solid #007bff; }
    .tweet { background: #f7f9fa; padding: 12px; margin: 10px 0; border-radius: 6px; border-left: 3px solid #1d9bf0; font-size: 14px; }
    .author { font-weight: 600; color: #0f1419; }
    .username { color: #536471; font-weight: normal; }
    .text { color: #0f1419; line-height: 1.4; margin: 8px 0; }
    .link { color: #1d9bf0; text-decoration: none; font-size: 13px; }
    .empty { color: #536471; font-style: italic; }
    .summary { background: #e7f3ff; padding: 15px; border-radius: 6px; margin: 15px 0; border-left: 4px solid #0066cc; }
  </style>
</head>
<body>
  <div class="container">
    <h1>🔒 Daily Security Bulletin</h1>
    <p style="color: #536471;">${new Date().toLocaleString('en-US', { 
      weekday: 'long',
      year: 'numeric', 
      month: 'long', 
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'America/Denver',
      timeZoneName: 'short'
    })}</p>
`;

  const categories = [
    { key: 'critical', title: '🚨 Critical & Zero-Days', color: '#dc3545' },
    { key: 'openclaw', title: '🤖 OpenClaw', color: '#6610f2' },
    { key: 'npm', title: '📦 npm Ecosystem', color: '#cb3837' },
    { key: 'nodejs', title: '🟢 Node.js', color: '#339933' },
    { key: 'other', title: '🔍 Other Security News', color: '#6c757d' }
  ];

  let totalItems = 0;
  for (const cat of categories) {
    const tweets = digest[cat.key];
    totalItems += tweets.length;
    
    html += `<h2 style="border-left-color: ${cat.color};">${cat.title} (${tweets.length})</h2>`;
    
    if (tweets.length === 0) {
      html += `<p class="empty">No items found.</p>`;
      continue;
    }
    
    // Show top 5 per category
    tweets.slice(0, 5).forEach(tweet => {
      html += `
      <div class="tweet">
        <div class="author">
          ${tweet.author?.name || 'Unknown'}
          <span class="username">@${tweet.author?.username || 'unknown'}</span>
        </div>
        <div class="text">${tweet.text.replace(/\n/g, '<br>')}</div>
        <a href="${tweet.url}" class="link">View →</a>
      </div>
      `;
    });
    
    if (tweets.length > 5) {
      html += `<p class="empty">...and ${tweets.length - 5} more</p>`;
    }
  }
  
  html += `
    <div class="summary">
      <strong>📊 Summary:</strong> ${totalItems} security-related items found across ${categories.length} categories.
    </div>
  </div>
</body>
</html>
`;
  
  return html;
}

async function generateBulletin() {
  console.log('🔍 Searching X for security topics...');
  
  // Search all queries (5 tweets per query = ~20 max total)
  const results = await searchMultiple(SECURITY_QUERIES, 5);
  
  // Count total tweets found
  let totalTweets = 0;
  for (const tweets of Object.values(results)) {
    if (Array.isArray(tweets)) {
      totalTweets += tweets.length;
    }
  }
  
  console.log(`✓ Found ${totalTweets} tweets across ${SECURITY_QUERIES.length} queries`);
  
  // Digest to summary + short HTML
  const digest = digestTweets(results);
  const html = formatDigestHTML(digest);
  
  return html;
}

async function sendEmail(html) {
  console.log('📧 Sending email via himalaya...');
  
  const subject = `Security Bulletin - ${new Date().toLocaleDateString('en-US', { timeZone: 'America/Denver' })}`;
  const to = 'nbrownevs@gmail.com';
  
  // Create raw EML message with HTML MIME type
  const eml = `To: ${to}
From: jeebsjenkins@fastmail.com
Subject: ${subject}
Content-Type: text/html; charset=utf-8

${html}`;
  
  // Save to temp EML file
  const tempEml = '/tmp/security-bulletin.eml';
  fs.writeFileSync(tempEml, eml, 'utf8');
  
  try {
    await execAsync(`himalaya message send < "${tempEml}"`);
    
    console.log(`✓ Email sent to ${to}`);
    
    // Clean up
    fs.unlinkSync(tempEml);
  } catch (error) {
    console.error('✗ Error sending email:', error.message);
    throw error;
  }
}

async function main() {
  try {
    const html = await generateBulletin();
    await sendEmail(html);
    console.log('✅ Daily security bulletin complete!');
  } catch (error) {
    console.error('❌ Error generating bulletin:', error.message);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  main();
}

module.exports = { generateBulletin, sendEmail };
