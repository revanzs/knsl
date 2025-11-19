/**
 * Service class for handling temporary email operations
 * Using tempmail.lol package with correct import syntax
 */
import pkg from 'tempmail.lol';
const { TempMail } = pkg;

export class EmailService {
  /**
   * Initialize the email service with an API key
   * @param {string|null} apiKey - The API key for tempmail.lol service
   */
  constructor(apiKey = null) {
    this.client = apiKey ? new TempMail(apiKey) : new TempMail();
  }

  /**
   * Creates a new temporary inbox
   * @param {Object} options - Inbox creation options
   * @param {string} options.domain - Optional domain for the email
   * @param {string} options.prefix - Optional prefix for the email
   * @param {boolean} options.community - Use community domain (default: false)
   * @returns {Promise<Object>} The created inbox object with 'address' and 'token' attributes
   * @throws {Error} If inbox creation fails
   */
  async createInbox(options = {}) {
    try {
      const inbox = await this.client.createInbox(options);
      return inbox;
    } catch (error) {
      throw new Error(`Failed to create inbox: ${error.message}`);
    }
  }

  /**
   * Checks inbox messages for a given token
   * @param {string} token - The inbox access token
   * @returns {Promise<Array>} Array of email objects
   * @throws {Error} If checking inbox fails
   */
  async checkInbox(token) {
    try {
      const emails = await this.client.checkInbox(token);
      return emails || [];
    } catch (error) {
      throw new Error(`Failed to check inbox: ${error.message}`);
    }
  }
}
