/**
 * Main entry point for B402.ai Bulk Account Generator
 */
import readline from 'readline';
import { B402BulkGenerator } from './b402_bulk_generator.js';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function question(query) {
  return new Promise(resolve => rl.question(query, resolve));
}

async function main() {
  console.log('\n🎮 B402.ai Bulk Account Generator (Auto Mode)');
  console.log('='.repeat(50));
  console.log('🔥 Instant verification - no email waiting!');
  console.log('='.repeat(50) + '\n');

  try {
    // Configuration
    const NOCAPTCHA_TOKEN = (await question('Enter your nocaptcha.io API token: ')).trim();
    if (!NOCAPTCHA_TOKEN) {
      console.log('❌ Nocaptcha token is required!');
      rl.close();
      return;
    }

    const TEMPMAIL_API_KEY = (await question('Enter tempmail.lol API key (or press Enter to skip): ')).trim() || null;
    const count = parseInt(await question('How many accounts to generate? '));
    const proxy = (await question('Enter proxy (usr:pwd@ip:port) or press Enter to skip: ')).trim() || null;
    const delay = parseInt((await question('Delay between accounts in seconds (default 5): ')).trim() || '5');

    rl.close();

    // Initialize generator
    const generator = new B402BulkGenerator(NOCAPTCHA_TOKEN, TEMPMAIL_API_KEY);

    // Generate accounts
    await generator.generateBulkAccounts(
      count,
      proxy,
      delay,
      'b402_accounts.json'
    );

    console.log('\n✨ Generation complete! Check b402_accounts.json for results.');
  } catch (error) {
    console.error('❌ Error:', error.message);
    rl.close();
  }
}

main();
