const nodemailer = require('nodemailer');
//forSMTP
// Unified SMTP configuration - uses EMAIL_* environment variables
const getSMTPConfig = () => {
  const config = {
    host: process.env.EMAIL_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.EMAIL_PORT || '587', 10),
    secure: process.env.EMAIL_SECURE === 'true' || process.env.EMAIL_PORT === '465', // true for 465, false for other ports
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  };

  // Validate that email credentials are provided
  if (!config.auth.user || !config.auth.pass) {
    console.warn('EMAIL_USER and EMAIL_PASS not configured. Email notifications will be disabled.');
    return null; // Return null instead of throwing
  }

  return config;
};

// create reusable transporter object using SMTP transport
const createTransporter = async () => {
  try {
    const transportConfig = getSMTPConfig();

    // If email is not configured, return a dummy transporter
    if (!transportConfig) {
      console.warn('Email service not configured. Returning dummy transporter.');
      return nodemailer.createTransport({ jsonTransport: true });
    }

    const transporter = nodemailer.createTransport(transportConfig);

    // Verify SMTP connection configuration (but don't throw if it fails)
    try {
      await transporter.verify();
      console.log('SMTP connection verified successfully');
    } catch (verifyError) {
      console.warn('SMTP verification failed, but continuing:', verifyError.message);
      // Don't throw - allow email sending to be attempted anyway
    }
    return transporter;
  } catch (error) {
    console.error('Failed to create email transporter:', error);
    // Return a dummy transporter that will fail gracefully
    return nodemailer.createTransport({ jsonTransport: true });
  }
};

// create ARU-specific transporter object using SMTP transport
// Uses the same unified SMTP configuration
const createARUTransporter = async () => {
  try {
    const transportConfig = getSMTPConfig();
    const transporter = nodemailer.createTransport(transportConfig);

    // Verify SMTP connection configuration
    await transporter.verify();
    console.log('ARU SMTP connection verified successfully');
    return transporter;
  } catch (error) {
    console.error('Failed to create ARU email transporter:', error);
    throw new Error('ARU email service configuration error: ' + error.message);
  }
};

// send password reset email
const sendPasswordResetEmail = async (email, resetToken, frontendUrl) => {
  try {
    const transporter = await createTransporter();

    const resetUrl = `${frontendUrl}/reset-password?token=${resetToken}`;

    const mailOptions = {
      from: process.env.EMAIL_USER || 'noreply@bukidnonstate.edu.ph',
      to: email,
      subject: 'Password Reset Request - BUKSU Alumni MS',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background-color: #f8f9fa; padding: 20px; text-align: center;">
            <h2 style="color: #333; margin: 0;">BUKSU Alumni Monitoring System</h2>
          </div>
          
          <div style="padding: 30px 20px;">
            <h3 style="color: #333;">Password Reset Request</h3>
            
            <p>Hello,</p>
            
            <p>We received a request to reset your password for your BUKSU Alumni Monitoring System account.</p>
            
            <p>To reset your password, please click the button below:</p>
            
            <div style="text-align: center; margin: 30px 0;">
              <a href="${resetUrl}" 
                 style="background-color: #007bff; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block;">
                Reset Password
              </a>
            </div>
            
            <p>Or copy and paste this link into your browser:</p>
            <p style="word-break: break-all; color: #007bff;">${resetUrl}</p>
            
            <p><strong>Important:</strong></p>
            <ul>
              <li>This link will expire in 1 hour</li>
              <li>If you didn't request this password reset, please ignore this email</li>
              <li>For security reasons, this link can only be used once</li>
            </ul>
            
            <p>If you're having trouble clicking the button, copy and paste the URL above into your web browser.</p>
            
            <hr style="margin: 30px 0; border: none; border-top: 1px solid #eee;">
            
            <p style="color: #666; font-size: 14px;">
              This email was sent from BUKSU Alumni Monitoring System.<br>
              If you have any questions, please contact the system administrator.
            </p>
          </div>
        </div>
      `,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('Password reset email sent:', info.messageId);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('Error sending password reset email:', error);
    return { success: false, error: error.message };
  }
};

// send password reset confirmation email
const sendPasswordResetConfirmation = async (email) => {
  try {
    const transporter = await createTransporter();

    const mailOptions = {
      from: process.env.EMAIL_USER || 'noreply@bukidnonstate.edu.ph',
      to: email,
      subject: 'Password Reset Successful - BUKSU Alumni MS',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background-color: #d4edda; padding: 20px; text-align: center;">
            <h2 style="color: #155724; margin: 0;">BUKSU Alumni Monitoring System</h2>
          </div>
          
          <div style="padding: 30px 20px;">
            <h3 style="color: #155724;">Password Reset Successful</h3>
            
            <p>Hello,</p>
            
            <p>Your password has been successfully reset for your BUKSU Alumni Monitoring System account.</p>
            
            <p>If you made this change, no further action is required.</p>
            
            <p>If you did not make this change, please contact the system administrator immediately.</p>
            
            <hr style="margin: 30px 0; border: none; border-top: 1px solid #eee;">
            
            <p style="color: #666; font-size: 14px;">
              This email was sent from BUKSU Alumni Monitoring System.<br>
              If you have any questions, please contact the system administrator.
            </p>
          </div>
        </div>
      `,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('Password reset confirmation email sent:', info.messageId);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('Error sending password reset confirmation email:', error);
    return { success: false, error: error.message };
  }
};

// send ARU invitation email with credentials
const sendARUInvitation = async (email, password, frontendUrl) => {
  try {
    const transporter = await createARUTransporter();

    const loginUrl = `${frontendUrl}/login`; // Login page URL

    // Use unified SMTP configuration
    const fromEmail = process.env.EMAIL_USER || 'noreply@bukidnonstate.edu.ph';

    const mailOptions = {
      from: fromEmail,
      to: email,
      subject: 'Welcome to BUKSU Alumni MS - ARU Account Credentials',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background-color: #007bff; padding: 20px; text-align: center;">
            <h2 style="color: white; margin: 0;">BUKSU Alumni Monitoring System</h2>
            <p style="color: white; margin: 5px 0 0 0; font-size: 14px;">Alumni Relation Unit Dashboard</p>
          </div>
          
          <div style="padding: 30px 20px;">
            <h3 style="color: #333; margin-top: 0;">Welcome, ARU Administrator!</h3>
            
            <p>Hello,</p>
            
            <p>Your ARU (Alumni Relation Unit) account has been created for the BUKSU Alumni Monitoring System - Alumni Relation Unit Dashboard.</p>
            
            <div style="background-color: #d4edda; border-left: 4px solid #28a745; padding: 15px; margin: 20px 0;">
              <p style="margin: 0; color: #155724;"><strong>✅ Account Created Successfully</strong></p>
              <p style="margin: 8px 0 0 0; color: #155724;">Your account credentials have been generated and are ready to use. Please find your login information below.</p>
            </div>
            
            <div style="background-color: #f8f9fa; border-left: 4px solid #007bff; padding: 20px; margin: 20px 0;">
              <h4 style="color: #333; margin-top: 0;">Your Login Credentials:</h4>
              <table style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #555; width: 120px;">Email:</td>
                  <td style="padding: 8px 0; color: #333;">${email}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #555;">Password:</td>
                  <td style="padding: 8px 0; color: #333; font-family: monospace; font-size: 16px; letter-spacing: 1px;">${password}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #555;">Role:</td>
                  <td style="padding: 8px 0; color: #333;">ARU (Alumni Relation Unit)</td>
                </tr>
              </table>
            </div>
            
            <div style="background-color: #e7f3ff; border-left: 4px solid #007bff; padding: 15px; margin: 20px 0;">
              <p style="margin: 0; color: #004085;"><strong>📧 Confirmation</strong></p>
              <p style="margin: 8px 0 0 0; color: #004085;">This email confirms that your ARU account has been created and your credentials have been sent to this email address.</p>
              <p style="margin: 8px 0 0 0; color: #004085;">If you did not request this account, please contact the system administrator immediately.</p>
            </div>
            
            <p>To access your Alumni Relation Unit Dashboard, please click the button below:</p>
            
            <div style="text-align: center; margin: 30px 0;">
              <a href="${loginUrl}" 
                 style="background-color: #007bff; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">
                Login to ARU Dashboard
              </a>
            </div>
            
            <p>Or copy and paste this link into your browser:</p>
            <p style="word-break: break-all; color: #007bff; background-color: #f8f9fa; padding: 10px; border-radius: 4px;">${loginUrl}</p>
            
            <div style="background-color: #fff3cd; border-left: 4px solid #ffc107; padding: 15px; margin: 20px 0;">
              <p style="margin: 0; color: #856404;"><strong>🔒 Security Reminder:</strong></p>
              <ul style="margin: 10px 0; padding-left: 20px; color: #856404;">
                <li><strong>This is a temporary password</strong> - Please change it immediately after your first login</li>
                <li>Keep your credentials secure and do not share them with anyone</li>
                <li>If you suspect unauthorized access, contact the system administrator immediately</li>
                <li>Never share your password via email or phone</li>
              </ul>
            </div>
            
            <div style="background-color: #e7f3ff; border-left: 4px solid #007bff; padding: 15px; margin: 20px 0;">
              <p style="margin: 0; color: #004085;"><strong>📋 What's Next?</strong></p>
              <ol style="margin: 10px 0; padding-left: 20px; color: #004085;">
                <li>Click the login button above or visit the login page</li>
                <li>Enter your email and temporary password</li>
                <li>Access the Alumni Relation Unit Dashboard</li>
                <li><strong>Change your temporary password immediately</strong> from the settings page for security</li>
              </ol>
            </div>
            
            <hr style="margin: 30px 0; border: none; border-top: 1px solid #eee;">
            
            <p style="color: #666; font-size: 14px;">
              <strong>Need Help?</strong><br>
              If you have any questions or need assistance accessing your account, please contact the system administrator.<br><br>
              This email was sent from BUKSU Alumni Monitoring System - Alumni Relation Unit.
            </p>
          </div>
          
          <div style="background-color: #f8f9fa; padding: 15px; text-align: center;">
            <p style="color: #666; font-size: 12px; margin: 0;">
              © ${new Date().getFullYear()} BUKSU Alumni Monitoring System. All rights reserved.
            </p>
          </div>
        </div>
      `,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('ARU invitation email sent:', info.messageId);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('Error sending ARU invitation email:', error);
    return { success: false, error: error.message };
  }
};

// send Course Coordinator invitation email with credentials and course assignment
const sendCourseCoordinatorInvitation = async (email, password, courseName, collegeName, frontendUrl) => {
  try {
    const transporter = await createARUTransporter();

    const loginUrl = `${frontendUrl}/login`; // Login page URL

    // Use unified SMTP configuration
    const fromEmail = process.env.EMAIL_USER || 'noreply@bukidnonstate.edu.ph';

    const mailOptions = {
      from: fromEmail,
      to: email,
      subject: 'Welcome to BUKSU Alumni MS - Course Coordinator Account Credentials',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background-color: #007bff; padding: 20px; text-align: center;">
            <h2 style="color: white; margin: 0;">BUKSU Alumni Monitoring System</h2>
            <p style="color: white; margin: 5px 0 0 0; font-size: 14px;">Course Coordinator Account</p>
          </div>
          
          <div style="padding: 30px 20px;">
            <h3 style="color: #333; margin-top: 0;">Welcome, Course Coordinator!</h3>
            
            <p>Hello,</p>
            
            <p>Your Course Coordinator account has been created for the BUKSU Alumni Monitoring System.</p>
            
            <div style="background-color: #d4edda; border-left: 4px solid #28a745; padding: 15px; margin: 20px 0;">
              <p style="margin: 0; color: #155724;"><strong>✅ Account Created Successfully</strong></p>
              <p style="margin: 8px 0 0 0; color: #155724;">Your account credentials have been generated and are ready to use. Please find your login information below.</p>
            </div>
            
            <div style="background-color: #e7f3ff; border-left: 4px solid #007bff; padding: 20px; margin: 20px 0;">
              <h4 style="color: #333; margin-top: 0;">📚 Your Course Assignment:</h4>
              <table style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #555; width: 140px;">Course:</td>
                  <td style="padding: 8px 0; color: #333; font-size: 16px;"><strong>${courseName}</strong></td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #555;">College:</td>
                  <td style="padding: 8px 0; color: #333; font-size: 16px;"><strong>${collegeName}</strong></td>
                </tr>
              </table>
              <p style="margin: 15px 0 0 0; color: #004085; font-style: italic;">
                You have been assigned as the <strong>${courseName}</strong> Course Coordinator in the <strong>${collegeName}</strong>.
              </p>
            </div>
            
            <div style="background-color: #f8f9fa; border-left: 4px solid #007bff; padding: 20px; margin: 20px 0;">
              <h4 style="color: #333; margin-top: 0;">Your Login Credentials:</h4>
              <table style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #555; width: 120px;">Email:</td>
                  <td style="padding: 8px 0; color: #333;">${email}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #555;">Password:</td>
                  <td style="padding: 8px 0; color: #333; font-family: monospace; font-size: 16px; letter-spacing: 1px;">${password}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #555;">Role:</td>
                  <td style="padding: 8px 0; color: #333;">Course Coordinator</td>
                </tr>
              </table>
            </div>
            
            <div style="background-color: #e7f3ff; border-left: 4px solid #007bff; padding: 15px; margin: 20px 0;">
              <p style="margin: 0; color: #004085;"><strong>📧 Confirmation</strong></p>
              <p style="margin: 8px 0 0 0; color: #004085;">This email confirms that your Course Coordinator account has been created and your credentials have been sent to this email address.</p>
              <p style="margin: 8px 0 0 0; color: #004085;">If you did not request this account, please contact the system administrator immediately.</p>
            </div>
            
            <p>To access your Course Coordinator Dashboard, please click the button below:</p>
            
            <div style="text-align: center; margin: 30px 0;">
              <a href="${loginUrl}" 
                 style="background-color: #007bff; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">
                Login to Course Coordinator Dashboard
              </a>
            </div>
            
            <p>Or copy and paste this link into your browser:</p>
            <p style="word-break: break-all; color: #007bff; background-color: #f8f9fa; padding: 10px; border-radius: 4px;">${loginUrl}</p>
            
            <div style="background-color: #fff3cd; border-left: 4px solid #ffc107; padding: 15px; margin: 20px 0;">
              <p style="margin: 0; color: #856404;"><strong>🔒 Security Reminder:</strong></p>
              <ul style="margin: 10px 0; padding-left: 20px; color: #856404;">
                <li><strong>This is a temporary password</strong> - Please change it immediately after your first login</li>
                <li>Keep your credentials secure and do not share them with anyone</li>
                <li>If you suspect unauthorized access, contact the system administrator immediately</li>
                <li>Never share your password via email or phone</li>
              </ul>
            </div>
            
            <div style="background-color: #e7f3ff; border-left: 4px solid #007bff; padding: 15px; margin: 20px 0;">
              <p style="margin: 0; color: #004085;"><strong>📋 What's Next?</strong></p>
              <ol style="margin: 10px 0; padding-left: 20px; color: #004085;">
                <li>Click the login button above or visit the login page</li>
                <li>Enter your email and temporary password</li>
                <li>Access the Course Coordinator Dashboard</li>
                <li><strong>Change your temporary password immediately</strong> from the settings page for security</li>
              </ol>
            </div>
            
            <hr style="margin: 30px 0; border: none; border-top: 1px solid #eee;">
            
            <p style="color: #666; font-size: 14px;">
              <strong>Need Help?</strong><br>
              If you have any questions or need assistance accessing your account, please contact the system administrator.<br><br>
              This email was sent from BUKSU Alumni Monitoring System - Course Coordinator Management.
            </p>
          </div>
          
          <div style="background-color: #f8f9fa; padding: 15px; text-align: center;">
            <p style="color: #666; font-size: 12px; margin: 0;">
              © ${new Date().getFullYear()} BUKSU Alumni Monitoring System. All rights reserved.
            </p>
          </div>
        </div>
      `,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('Course Coordinator invitation email sent:', info.messageId);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('Error sending Course Coordinator invitation email:', error);
    return { success: false, error: error.message };
  }
};

// Helper function to create a standardized email template
const createEmailTemplate = (title, content, footerText = '') => {
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
      <div style="background-color: #007bff; padding: 20px; text-align: center;">
        <h2 style="color: white; margin: 0;">BUKSU Alumni Monitoring System</h2>
        <p style="color: white; margin: 5px 0 0 0; font-size: 14px;">${title}</p>
      </div>
      
      <div style="padding: 30px 20px; background-color: #ffffff;">
        ${content}
      </div>
      
      ${footerText ? `
      <div style="background-color: #f8f9fa; padding: 15px 20px; text-align: center; border-top: 1px solid #e9ecef;">
        <p style="margin: 0; color: #6c757d; font-size: 12px;">${footerText}</p>
      </div>
      ` : ''}
      
      <div style="background-color: #f8f9fa; padding: 15px 20px; text-align: center; border-top: 1px solid #e9ecef;">
        <p style="margin: 0; color: #6c757d; font-size: 12px;">
          This is an automated notification from BUKSU Alumni Monitoring System.<br>
          Please do not reply to this email.
        </p>
      </div>
    </div>
  `;
};

// send generic notification email
const sendNotificationEmail = async (email, subject, htmlContent) => {
  try {
    const transporter = await createTransporter();

    // Check if email is configured
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
      console.warn('Email service not configured. Skipping email notification.');
      return { success: false, error: 'Email service not configured' };
    }

    // Wrap content in template if it's not already wrapped
    let finalHtml = htmlContent;
    if (!htmlContent.includes('BUKSU Alumni Monitoring System')) {
      finalHtml = createEmailTemplate(subject, htmlContent);
    }

    const mailOptions = {
      from: process.env.EMAIL_USER || 'noreply@bukidnonstate.edu.ph',
      to: email,
      subject: `[BUKSU Alumni MS] ${subject}`,
      html: finalHtml,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('Notification email sent:', info.messageId);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('Error sending notification email:', error);
    // Don't throw - just return error so calling code can handle it
    return { success: false, error: error.message };
  }
};

module.exports = {
  sendPasswordResetEmail,
  sendPasswordResetConfirmation,
  sendARUInvitation,
  sendCourseCoordinatorInvitation,
  sendNotificationEmail,
};
