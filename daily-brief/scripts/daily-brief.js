#!/usr/bin/env node

/**
 * Daily Brief - Data Collection
 * Collects scripture and security tweets for the daily brief
 * OpenClaw will handle grok digestion and business idea generation
 */

const fs = require('fs');
const path = require('path');

// Scripture verses about trusting the Lord
const TRUST_SCRIPTURES = [
  { ref: 'Proverbs 3:5-6', text: 'Trust in the LORD with all your heart and lean not on your own understanding; in all your ways submit to him, and he will make your paths straight.' },
  { ref: 'Psalm 37:5', text: 'Commit your way to the LORD; trust in him and he will do this.' },
  { ref: 'Isaiah 26:3', text: 'You will keep in perfect peace those whose minds are steadfast, because they trust in you.' },
  { ref: 'Psalm 56:3', text: 'When I am afraid, I put my trust in you.' },
  { ref: 'Jeremiah 17:7-8', text: 'But blessed is the one who trusts in the LORD, whose confidence is in him. They will be like a tree planted by the water that sends out its roots by the stream.' },
  { ref: 'Proverbs 16:3', text: 'Commit to the LORD whatever you do, and he will establish your plans.' },
  { ref: 'Psalm 62:8', text: 'Trust in him at all times, you people; pour out your hearts to him, for God is our refuge.' },
  { ref: 'Nahum 1:7', text: 'The LORD is good, a refuge in times of trouble. He cares for those who trust in him.' },
  { ref: '2 Samuel 22:31', text: 'As for God, his way is perfect: The word of the LORD is flawless; he shields all who take refuge in him.' },
  { ref: 'Psalm 18:2', text: 'The LORD is my rock, my fortress and my deliverer; my God is my rock, in whom I take refuge, my shield and the horn of my salvation, my stronghold.' }
];

// Security queries - focused with engagement filter (max ~20 tweets total)
// Using min_faves to only get high-traction posts
const SECURITY_QUERIES = [
  '(CVE OR zero-day OR "critical vulnerability") min_faves:50 -filter:retweets',
  '(npm OR nodejs) (security OR vulnerability) min_faves:30 -filter:retweets',
  '"supply chain" (attack OR security) min_faves:30 -filter:retweets',
  'openclaw'
];

/**
 * Get random scripture about trusting the Lord
 */
function getScripture() {
  const scripture = TRUST_SCRIPTURES[Math.floor(Math.random() * TRUST_SCRIPTURES.length)];
  return scripture;
}

/**
 * Search X for security content
 */
async function searchSecurity() {
  console.log('🔍 Searching X for security updates...');
  
  // Import the x skill search module
  const xSkillPath = path.join(__dirname, '../../x/search.js');
  if (!fs.existsSync(xSkillPath)) {
    console.error('✗ X skill not found at:', xSkillPath);
    return { results: {}, totalTweets: 0, tweets: [] };
  }
  
  const { searchMultiple } = require(xSkillPath);
  const results = await searchMultiple(SECURITY_QUERIES, 5); // 4 queries × 5 = ~20 max
  
  // Collect all tweets into flat array with engagement metrics
  const allTweets = [];
  let totalTweets = 0;
  
  for (const [query, tweets] of Object.entries(results)) {
    if (Array.isArray(tweets)) {
      totalTweets += tweets.length;
      allTweets.push(...tweets.map(t => ({
        query,
        username: t.author?.username || t.username,
        name: t.author?.name,
        text: t.text,
        created_at: t.created_at,
        url: t.url,
        likes: t.metrics?.like_count || 0,
        retweets: t.metrics?.retweet_count || 0,
        replies: t.metrics?.reply_count || 0,
        engagement: (t.metrics?.like_count || 0) + (t.metrics?.retweet_count || 0) * 2 + (t.metrics?.reply_count || 0)
      })));
    }
  }
  
  // Sort by engagement and take top 20
  allTweets.sort((a, b) => b.engagement - a.engagement);
  const topTweets = allTweets.slice(0, 20);
  
  console.log(`✓ Found ${totalTweets} security-related tweets, selected top ${topTweets.length} by engagement`);
  return { results, totalTweets, tweets: topTweets };
}

/**
 * Main execution - output JSON for OpenClaw to process
 */
async function main() {
  try {
    console.log('📋 Collecting data for daily brief...\n');
    
    // Get scripture
    const scripture = getScripture();
    console.log(`📖 Scripture: ${scripture.ref}`);
    
    // Yesterday's memory
    const yesterday = getYesterdaySummary();
    
    // Search security
    const security = await searchSecurity();
    
    // Output JSON
    const data = {
      date: new Date().toISOString(),
      scripture,
      yesterday,
      security
    };
    
    console.log('\n✅ Data collection complete!');
    console.log('\n--- JSON OUTPUT ---');
    console.log(JSON.stringify(data, null, 2));
    
  } catch (error) {
    console.error('❌ Error collecting data:', error.message);
    process.exit(1);
  }
}

function getYesterdaySummary() {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayFile = `memory/${yesterday.toISOString().slice(0,10)}.md`;
  
  console.log(`📝 Reading yesterday: ${yesterdayFile}`);
  
  try {
    if (fs.existsSync(yesterdayFile)) {
      const content = fs.readFileSync(yesterdayFile, 'utf8');
      return {
        file: yesterdayFile,
        content: content.slice(0, 2000) // Truncate for JSON
      };
    } else {
      return { file: yesterdayFile, content: 'No activity logged yesterday.' };
    }
  } catch (error) {
    return { file: yesterdayFile, content: "Unable to read yesterday's log." };
  }
}

// Run if called directly
if (require.main === module) {
  main();
}

module.exports = { getScripture, searchSecurity, SECURITY_QUERIES, TRUST_SCRIPTURES };
