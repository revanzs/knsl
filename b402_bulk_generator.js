/**
 * Bulk account generator for B402.ai with wallet and email automation
 */
import fs from 'fs/promises';
import { B402AuthService } from './services/B402AuthService.js';
import { EmailService } from './services/EmailService.js';

export class B402BulkGenerator {
  /**
   * Initialize the bulk generator
   * @param {string} nocaptchaToken - API token for nocaptcha.io
   * @param {string|null} tempmailApiKey - API key for tempmail.lol
   */
  constructor(nocaptchaToken, tempmailApiKey = null) {
    this.authService = new B402AuthService(nocaptchaToken);
    this.emailService = new EmailService(tempmailApiKey);
    this.results = [];
  }

  /**
   * Wait for verification code email and extract the code
   * @param {string} inboxToken - Token for the temporary inbox
   * @param {number} timeout - Maximum time to wait in seconds (default 5 minutes)
   * @returns {Promise<string>} 6-digit verification code
   * @throws {Error} If code not received within timeout
   */
  async waitForVerificationCode(inboxToken, timeout = 300) {
    console.log('📧 Waiting for verification code email...');
    const startTime = Date.now();

    while (Date.now() - startTime < timeout * 1000) {
      try {
        const emails = await this.emailService.checkInbox(inboxToken);

        if (emails && emails.length > 0) {
          // Look for verification code in the most recent email
          for (const email of emails) {
            const subject = email.subject || '';
            const bodyText = email.body_text || '';
            const bodyHtml = email.body_html || '';

            // Combine all text to search
            const fullText = `${subject} ${bodyText} ${bodyHtml}`;

            // Search for 6-digit code
            const codeMatch = fullText.match(/\b(\d{6})\b/);
            if (codeMatch) {
              const code = codeMatch[1];
              console.log(`✅ Verification code found: ${code}`);
              return code;
            }
          }
        }

        // Wait before checking again
        await new Promise(resolve => setTimeout(resolve, 5000));
        console.log('⏳ Still waiting for email...');
      } catch (error) {
        console.log(`⚠️ Error checking inbox: ${error.message}`);
        await new Promise(resolve => setTimeout(resolve, 5000));
      }
    }

    throw new Error(`Verification code not received within ${timeout} seconds`);
  }

  /**
   * Generate a single B402.ai account with automatic code extraction from OTP
   * @param {number} accountNumber - Account number for logging
   * @param {string|null} proxy - Proxy for captcha solving
   * @returns {Promise<Object>} Account details including wallet, email, and auth tokens
   */
  async generateSingleAccount(accountNumber, proxy = null) {
    console.log('\n' + '='.repeat(70));
    console.log(`🎯 Generating Account #${accountNumber}`);
    console.log('='.repeat(70) + '\n');

    try {
      // Step 1: Create temporary email
      console.log('📧 Creating temporary email...');
      const inbox = await this.emailService.createInbox();
      const email = inbox.address;
      const inboxToken = inbox.token;
      console.log(`✅ Email created: ${email}\n`);

      // Step 2: Generate wallet
      console.log('💼 Generating wallet...');
      const wallet = this.authService.generateWallet();
      console.log(`✅ Wallet: ${wallet.address}\n`);

      // Step 3: Generate lid
      const lid = this.authService.generateLid();
      console.log(`🔑 Session LID: ${lid}\n`);

      // Step 4: Get captcha token
      console.log('🤖 Solving captcha...');
      const turnstileToken = await this.authService.getCaptchaToken(proxy);
      console.log();

      // Step 5: Get nonce
      console.log('🔐 Getting nonce...');
      const nonceResult = await this.authService.getNonce(
        wallet.address,
        turnstileToken,
        lid
      );
      const nonce = nonceResult.nonce;
      console.log();

      // Step 6: Sign nonce
      console.log('✍️ Signing nonce...');
      const signature = this.authService.signMessage(nonce, wallet.privateKey);
      console.log('✅ Signature generated\n');

      // Step 7: Send verification email
      console.log('📤 Sending verification request...');
      const verifyResult = await this.authService.verifyEmail(
        wallet.address,
        signature,
        email,
        lid
      );
      const otpToken = verifyResult.otp;
      console.log();

      // Step 8: Extract verification code from OTP (no email wait needed!)
      console.log('🔓 Extracting verification code from OTP...');
      const verificationCode = this.authService.extractCodeFromOtp(otpToken);
      console.log();

      // Step 9: Complete verification
      console.log('✅ Completing verification...');
      const authResult = await this.authService.callbackVerification(
        email,
        verificationCode,
        otpToken,
        wallet.address,
        lid
      );
      console.log();

      // Step 10: Check user status
      console.log('📊 Checking user status...');
      const userStatus = await this.authService.checkUserStatus(authResult.jwt);
      console.log();

      const result = {
        accountNumber,
        wallet,
        email,
        lid,
        verificationCode,
        jwt: authResult.jwt,
        refreshToken: authResult.refreshToken,
        userStatus,
        status: 'completed'
      };

      console.log('='.repeat(70));
      console.log(`✅ Account #${accountNumber} Generated Successfully!`);
      console.log('='.repeat(70) + '\n');

      return result;
    } catch (error) {
      console.log(`❌ Failed to generate account #${accountNumber}: ${error.message}\n`);
      return {
        accountNumber,
        status: 'failed',
        error: error.message
      };
    }
  }

  /**
   * Generate multiple B402.ai accounts with automatic verification
   * @param {number} count - Number of accounts to generate
   * @param {string|null} proxy - Proxy for captcha solving
   * @param {number} delayBetween - Delay between accounts in seconds
   * @param {string} outputFile - JSON file to save results
   * @returns {Promise<Array>} List of generated account details
   */
  async generateBulkAccounts(count, proxy = null, delayBetween = 5, outputFile = 'b402_accounts.json') {
    console.log('\n' + '🌟'.repeat(35));
    console.log('🚀 B402.ai Bulk Account Generator (Auto Mode)');
    console.log(`📊 Target: ${count} accounts`);
    console.log('🔥 No email waiting required - instant verification!');
    console.log('🌟'.repeat(35) + '\n');

    const results = [];
    let successful = 0;
    let failed = 0;

    for (let i = 1; i <= count; i++) {
      const result = await this.generateSingleAccount(i, proxy);
      results.push(result);

      if (result.status === 'completed') {
        successful++;
      } else if (result.status === 'failed') {
        failed++;
      }

      // Save progress after each account
      await this.saveResults(results, outputFile);

      // Delay between accounts (except for last one)
      if (i < count) {
        console.log(`⏳ Waiting ${delayBetween} seconds before next account...\n`);
        await new Promise(resolve => setTimeout(resolve, delayBetween * 1000));
      }
    }

    // Final summary
    console.log('\n' + '='.repeat(70));
    console.log('📊 GENERATION SUMMARY');
    console.log('='.repeat(70));
    console.log(`✅ Successful: ${successful}/${count}`);
    console.log(`❌ Failed: ${failed}/${count}`);
    console.log(`💾 Results saved to: ${outputFile}`);
    console.log('='.repeat(70) + '\n');

    return results;
  }

  /**
   * Save results to JSON file
   * @param {Array} results - List of account results
   * @param {string} filename - Output filename
   */
  async saveResults(results, filename) {
    await fs.writeFile(filename, JSON.stringify(results, null, 2), 'utf-8');
  }
}
