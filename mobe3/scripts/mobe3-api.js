#!/usr/bin/env node

/**
 * mobe3 API CLI wrapper
 * Reads credentials from macOS keychain and executes API operations
 */

const { execSync } = require('child_process');
const https = require('https');
const http = require('http');

// Get credentials from keychain
function getKeychainValue(account, service) {
  try {
    return execSync(
      `security find-generic-password -a "${account}" -s "${service}" -w`,
      { encoding: 'utf8' }
    ).trim();
  } catch (e) {
    return null;
  }
}

// Parse command line arguments
function parseArgs(args) {
  const result = { options: {} };
  let i = 0;
  
  // First arg is method
  result.method = args[i++]?.toUpperCase() || 'GET';
  
  // Second arg is endpoint
  result.endpoint = args[i++] || '';
  
  // Rest are options or data
  while (i < args.length) {
    const arg = args[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const value = args[++i];
      result.options[key] = value;
    } else if (!result.data) {
      // Treat as JSON data for POST/PUT
      result.data = arg;
    }
    i++;
  }
  
  return result;
}

// Make HTTP request
function request(options, body) {
  return new Promise((resolve, reject) => {
    const url = new URL(options.url);
    const isHttps = url.protocol === 'https:';
    const lib = isHttps ? https : http;
    
    const reqOptions = {
      hostname: url.hostname,
      port: url.port || (isHttps ? 443 : 80),
      path: url.pathname + url.search,
      method: options.method,
      headers: options.headers
    };
    
    const req = lib.request(reqOptions, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, data });
        }
      });
    });
    
    req.on('error', reject);
    
    if (body) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

async function main() {
  const args = process.argv.slice(2);
  
  if (args.length === 0 || args[0] === '--help') {
    console.log(`Usage: mobe3-api.js <method> <endpoint> [options] [data]

Methods: get, post, put, delete

Options:
  --filter "field:value"   Filter results
  --cols "col1,col2"       Select columns
  --rows N                 Limit results
  --orderby "field"        Sort order

Examples:
  mobe3-api.js get item --filter "itemid:ITEM001"
  mobe3-api.js post item '{"itemid":"NEW","description":"Test"}'
`);
    process.exit(0);
  }
  
  // Get credentials
  const sesstoken = getKeychainValue('mobe3', 'mobe3-sesstoken');
  const host = getKeychainValue('mobe3', 'mobe3-host');
  
  if (!sesstoken || !host) {
    console.error('Error: mobe3 credentials not found in keychain.');
    console.error('Set them with:');
    console.error('  security add-generic-password -a mobe3 -s mobe3-sesstoken -w "YOUR_TOKEN"');
    console.error('  security add-generic-password -a mobe3 -s mobe3-host -w "https://your-host.com"');
    process.exit(1);
  }
  
  const parsed = parseArgs(args);
  const { method, endpoint, options, data } = parsed;
  
  if (!endpoint) {
    console.error('Error: endpoint required');
    process.exit(1);
  }
  
  // Build URL - structure is {host}/{app}/{endpoint}
  const app = options.app || 'wms';
  let url = `${host}/${app}/${endpoint}`;
  const params = new URLSearchParams();
  
  if (options.filter) params.set('filter', options.filter);
  if (options.cols) params.set('cols', options.cols);
  if (options.rows) params.set('rows', options.rows);
  if (options.orderby) params.set('orderby', options.orderby);
  
  const queryString = params.toString();
  if (queryString) url += '?' + queryString;
  
  // Make request
  const headers = {
    'Content-Type': 'application/json',
    'sesstoken': sesstoken,
    'devicetag': 'openclaw-agent'
  };
  
  let body = null;
  if (data && (method === 'POST' || method === 'PUT')) {
    try {
      body = JSON.parse(data);
      // Wrap in rows array if not already
      if (!body.rows && !body.table) {
        body = { rows: [body] };
      }
    } catch (e) {
      console.error('Error: Invalid JSON data');
      process.exit(1);
    }
  }
  
  try {
    const response = await request({ url, method, headers }, body);
    
    if (response.status >= 400) {
      console.error(`Error ${response.status}:`, JSON.stringify(response.data, null, 2));
      process.exit(1);
    }
    
    console.log(JSON.stringify(response.data, null, 2));
  } catch (e) {
    console.error('Request failed:', e.message);
    process.exit(1);
  }
}

main();
