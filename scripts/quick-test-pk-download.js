/**
 * Quick test: checks whether PK faculty timetable files can be downloaded automatically.
 * Run with: node scripts/quick-test-pk-download.js
 *
 * SCRUM-39 result written here — see console output.
 */

const { Buffer } = require('buffer');
const https = require('https');
const http = require('http');
const path = require('path');
const fs = require('fs');

/** URLs from SCRUM-39 ticket. */
const TEST_URLS = [
  {
    label: 'Informatyka – fk-planer (SPA, no direct file)',
    url: 'https://ii.pk.edu.pl/~fkruzel/fk-planer-lti/public/plan-st/',
    expectDirectFile: false,
  },
  {
    label: 'Informatyka – download.php endpoint',
    url: 'https://ii.pk.edu.pl/~fkruzel/fk-planer-lti/public/plan-st/download.php',
    expectDirectFile: true,
  },
  {
    label: 'Matematyka – direct .xls',
    url: 'https://it.pk.edu.pl/wp-content/uploads/2026/10/28102026_MATEMATYKA-zima-rozklad-2026_27.xls',
    expectDirectFile: true,
  },
  {
    label: 'Matematyka Stosowana – direct .xls',
    url: 'https://it.pk.edu.pl/wp-content/uploads/2026/10/09102026_MATEMATYKA-STOSOWANA-zima-2026_27.xls',
    expectDirectFile: true,
  },
  {
    label: 'WIiTCh schedules page',
    url: 'https://it.pk.edu.pl/studenci/na-studiach/rozklady-zajec/',
    expectDirectFile: false,
  },
];

function fetchUrl(targetUrl, followRedirects = 5) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(targetUrl);
    const client = parsed.protocol === 'https:' ? https : http;
    const req = client.get(
      targetUrl,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          Accept: '*/*',
        },
        timeout: 10000,
      },
      (res) => {
        if (
          followRedirects > 0 &&
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location
        ) {
          const redirectUrl = new URL(res.headers.location, targetUrl).toString();
          return resolve(fetchUrl(redirectUrl, followRedirects - 1));
        }

        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode,
            contentType: res.headers['content-type'] ?? '',
            body: Buffer.concat(chunks),
          });
        });
      }
    );
    req.on('timeout', () => { req.destroy(); reject(new Error('Request timed out')); });
    req.on('error', reject);
  });
}

function isExcelContentType(ct) {
  return /spreadsheet|excel|openxml|octet-stream/i.test(ct);
}

async function testUrl(entry) {
  const { label, url } = entry;
  console.log(`\n${'─'.repeat(60)}`);
  console.log(`[${label}]`);
  console.log(`URL: ${url}`);

  try {
    const res = await fetchUrl(url);
    const size = res.body.length;
    const isExcelBody = isExcelContentType(res.contentType);
    const looksLikeBinary = size > 1000 && !res.body.slice(0, 5).toString().startsWith('<!');

    console.log(`HTTP: ${res.statusCode}  |  Content-Type: ${res.contentType}  |  Size: ${size} bytes`);

    if (res.statusCode === 200 && (isExcelBody || looksLikeBinary) && size > 1024) {
      const ext = url.endsWith('.xls') ? '.xls' : '.xlsx';
      const outName = path.join(
        'src',
        'fixtures',
        'plans',
        'download-' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-') + ext
      );
      fs.writeFileSync(outName, res.body);
      console.log(`✅ AUTOMATED DOWNLOAD SUCCEEDED  →  Saved: ${outName}`);
    } else if (res.statusCode === 200) {
      // HTML page – look for Excel links
      const html = res.body.toString('utf-8');
      const linkMatches = [...html.matchAll(/href=["']([^"']+\.(xlsx|xls))["']/gi)];
      if (linkMatches.length > 0) {
        console.log(`📄 HTML page with ${linkMatches.length} Excel link(s):`);
        linkMatches.forEach((m) => console.log(`   → ${m[1]}`));
      } else {
        const exportBtns = [...html.matchAll(/<button[^>]+id="([^"]*(?:export|xlsx|download)[^"]*)"[^>]*>([^<]+)<\/button>/gi)];
        if (exportBtns.length > 0) {
          console.log(`⚠️  JS-rendered export buttons (no direct HTTP link):`);
          exportBtns.forEach((m) => console.log(`   id="${m[1]}" label="${m[2].trim()}"`));
          console.log(`   → Automated download NOT POSSIBLE without browser/JS execution.`);
        } else {
          console.log(`ℹ️  HTML page, no direct Excel links found.`);
        }
      }
    } else {
      console.log(`❌ HTTP ${res.statusCode} – not accessible.`);
    }
  } catch (err) {
    console.log(`❌ Error: ${err.message}`);
  }
}

async function run() {
  console.log('='.repeat(60));
  console.log('SCRUM-39: PK Timetable Automated Download Quick Test');
  console.log('='.repeat(60));

  for (const entry of TEST_URLS) {
    await testUrl(entry);
  }

  console.log(`\n${'='.repeat(60)}`);
  console.log('Quick test complete. Results above written to SCRUM-39 ticket.');
}

run();
