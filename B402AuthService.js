/**
 * Service class for handling B402.ai authentication workflow
 */
import axios from 'axios';
import { ethers } from 'ethers';
import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';

export class B402AuthService {
  /**
   * Initialize the B402 authentication service
   * @param {string} nocaptchaToken - API token for nocaptcha.io service
   */
  constructor(nocaptchaToken) {
    this.baseUrl = 'https://www.b402.ai/api/api/v1';
    this.nocaptchaToken = nocaptchaToken;
    this.nocaptchaUrl = 'http://api.nocaptcha.io/api/wanda/cloudflare/universal';
    this.sitekey = '0x4AAAAAAB5QdBYvpAN8f8ZI';
    this.clientId = 'b402-s7chg25x';
  }

  /**
   * Generate a new Ethereum wallet
   * @returns {Object} Object containing address and privateKey
   */
  generateWallet() {
    const wallet = ethers.Wallet.createRandom();
    return {
      address: wallet.address,
      privateKey: wallet.privateKey
    };
  }

  /**
   * Get captcha token from nocaptcha.io service
   * @param {string|null} proxy - Proxy in format usr:pwd@ip:port
   * @returns {Promise<string>} Turnstile token for captcha bypass
   * @throws {Error} If captcha solving fails
   */
  async getCaptchaToken(proxy = null) {
    const headers = {
      'User-Token': this.nocaptchaToken,
      'Content-Type': 'application/json'
    };

    const payload = {
      href: 'https://www.b402.ai/experience-b402',
      sitekey: this.sitekey
    };

    if (proxy) {
      payload.proxy = proxy;
    }

    console.log('🔄 Solving captcha...');

    try {
      const response = await axios.post(this.nocaptchaUrl, payload, { headers });

      if (response.data.status !== 1) {
        throw new Error(`Captcha solving failed: ${response.data.msg || 'Unknown error'}`);
      }

      const token = response.data.data?.token;
      if (!token) {
        throw new Error('No token received from captcha service');
      }

      console.log(`✅ Captcha solved in ${response.data.cost || 'N/A'}`);
      return token;
    } catch (error) {
      throw new Error(`Captcha API request failed: ${error.message}`);
    }
  }

  /**
   * Generate a session lid (UUID v4)
   * @returns {string} Generated lid string
   */
  generateLid() {
    return uuidv4();
  }

  /**
   * Get nonce for wallet signing
   * @param {string} walletAddress - Ethereum wallet address
   * @param {string} turnstileToken - Cloudflare turnstile token
   * @param {string} lid - Session lid
   * @returns {Promise<Object>} Object containing nonce and message
   * @throws {Error} If nonce request fails
   */
  async getNonce(walletAddress, turnstileToken, lid) {
    const url = `${this.baseUrl}/auth/web3/challenge`;
    const headers = {
      'Content-Type': 'application/json',
      'ngrok-skip-browser-warning': 'true',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36'
    };

    const payload = {
      walletType: 'evm',
      walletAddress,
      turnstileToken,
      lid,
      clientId: this.clientId
    };

    console.log(`🔄 Getting nonce for wallet ${walletAddress}...`);

    try {
      const response = await axios.post(url, payload, { headers });
      console.log(`✅ Nonce received: ${response.data.nonce}`);
      return response.data;
    } catch (error) {
      throw new Error(`Nonce request failed: ${error.response?.status} - ${error.response?.data || error.message}`);
    }
  }

  /**
   * Sign a message with private key
   * @param {string} message - Message to sign (nonce)
   * @param {string} privateKey - Wallet private key
   * @returns {string} Signed message signature
   */
  signMessage(message, privateKey) {
    const wallet = new ethers.Wallet(privateKey);
    const signableMessage = `unique nonce ${message}`;
    const signature = wallet.signMessageSync(signableMessage);
    return signature;
  }

  /**
   * Extract verification code from base64 encoded OTP token
   * @param {string} otpToken - Base64 encoded OTP token
   * @returns {string} 6-digit verification code
   * @throws {Error} If code extraction fails
   */
  extractCodeFromOtp(otpToken) {
    try {
      // Decode base64
      const decoded = Buffer.from(otpToken, 'base64').toString('utf-8');
      
      // Format: email:code:timestamp:hash1:hash2
      const parts = decoded.split(':');
      
      if (parts.length >= 2) {
        const code = parts[1];
        console.log(`✅ Extracted verification code from OTP: ${code}`);
        return code;
      } else {
        throw new Error(`Invalid OTP format: ${decoded}`);
      }
    } catch (error) {
      throw new Error(`Failed to extract code from OTP: ${error.message}`);
    }
  }

  /**
   * Verify email and get OTP token
   * @param {string} walletAddress - Ethereum wallet address
   * @param {string} signature - Signed nonce
   * @param {string} email - Email address
   * @param {string} lid - Session lid
   * @returns {Promise<Object>} Object containing otp token
   * @throws {Error} If verification fails
   */
  async verifyEmail(walletAddress, signature, email, lid) {
    const url = `${this.baseUrl}/auth/web3/verify`;
    const headers = {
      'Content-Type': 'application/json',
      'ngrok-skip-browser-warning': 'true',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36'
    };

    const payload = {
      walletType: 'evm',
      walletAddress,
      signature,
      email,
      lid,
      clientId: this.clientId
    };

    console.log(`🔄 Verifying email ${email}...`);

    try {
      const response = await axios.post(url, payload, { headers });
      console.log('✅ OTP token received');
      return response.data;
    } catch (error) {
      throw new Error(`Email verification failed: ${error.response?.status} - ${error.response?.data || error.message}`);
    }
  }

  /**
   * Complete verification with email code
   * @param {string} email - Email address
   * @param {string} verificationCode - 6-digit code from email
   * @param {string} otpToken - OTP token from verify step
   * @param {string} walletAddress - Ethereum wallet address
   * @param {string} lid - Session lid
   * @returns {Promise<Object>} Object containing jwt and refreshToken
   * @throws {Error} If callback verification fails
   */
  async callbackVerification(email, verificationCode, otpToken, walletAddress, lid) {
    const url = `${this.baseUrl}/auth/web3/callback`;
    const headers = {
      'Content-Type': 'application/json',
      'ngrok-skip-browser-warning': 'true',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36'
    };

    const payload = {
      email,
      verificationCode,
      token: otpToken,
      walletType: 'evm',
      walletAddress,
      lid,
      clientId: this.clientId
    };

    console.log(`🔄 Completing verification with code ${verificationCode}...`);

    try {
      const response = await axios.post(url, payload, { headers });
      console.log('✅ JWT token received!');
      return response.data;
    } catch (error) {
      throw new Error(`Callback verification failed: ${error.response?.status} - ${error.response?.data || error.message}`);
    }
  }

  /**
   * Check user status with JWT token
   * @param {string} jwtToken - JWT authentication token
   * @returns {Promise<Object>} Object containing user status
   * @throws {Error} If status check fails
   */
  async checkUserStatus(jwtToken) {
    const url = `${this.baseUrl}/auth/user-status`;
    const headers = {
      'Authorization': `Bearer ${jwtToken}`,
      'ngrok-skip-browser-warning': 'true',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36'
    };

    console.log('🔄 Checking user status...');

    try {
      const response = await axios.get(url, { headers });
      console.log(`✅ User status: ${JSON.stringify(response.data)}`);
      return response.data;
    } catch (error) {
      throw new Error(`Status check failed: ${error.response?.status} - ${error.response?.data || error.message}`);
    }
  }
}
