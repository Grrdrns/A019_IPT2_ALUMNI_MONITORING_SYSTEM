const { BetaAnalyticsDataClient } = require('@google-analytics/data');
const fs = require('fs');
const path = require('path');

// Initialize GA4 client
let analyticsDataClient = null;

const initializeGA4 = () => {
  try {
    const propertyId = process.env.GA4_PROPERTY_ID;
    
    if (!propertyId) {
      console.warn('GA4_PROPERTY_ID not set. Google Analytics data will not be available.');
      return null;
    }

    // Check if we have service account credentials
    const hasServiceAccountPath = process.env.GA4_SERVICE_ACCOUNT_PATH;
    const hasServiceAccountJson = process.env.GA4_SERVICE_ACCOUNT_JSON;
    const hasGoogleCredentials = process.env.GOOGLE_APPLICATION_CREDENTIALS;

    // Only initialize if we have credentials configured
    if (!hasServiceAccountPath && !hasServiceAccountJson && !hasGoogleCredentials) {
      console.warn('GA4 service account credentials not configured. Google Analytics API data will not be available.');
      console.warn('To enable GA4 API integration, set up service account credentials (see GA4_SETUP.md)');
      return null;
    }

    // Option 1: Service account JSON file path
    if (hasServiceAccountPath) {
      // Check if the file actually exists before trying to use it
      const resolvedPath = path.resolve(hasServiceAccountPath);
      if (fs.existsSync(resolvedPath)) {
        process.env.GOOGLE_APPLICATION_CREDENTIALS = resolvedPath;
        analyticsDataClient = new BetaAnalyticsDataClient();
      } else {
        console.warn(`GA4 service account file not found: ${resolvedPath}`);
        console.warn('GA4 API data will not be available. Continuing without Google Analytics...');
        return null;
      }
    }
    // Option 2: Service account credentials as JSON string in env
    else if (hasServiceAccountJson) {
      try {
        const credentials = JSON.parse(process.env.GA4_SERVICE_ACCOUNT_JSON);
        analyticsDataClient = new BetaAnalyticsDataClient({
          credentials: credentials
        });
      } catch (parseError) {
        console.error('Error parsing GA4_SERVICE_ACCOUNT_JSON:', parseError.message);
        return null;
      }
    }
    // Option 3: Use GOOGLE_APPLICATION_CREDENTIALS environment variable
    else if (hasGoogleCredentials) {
      analyticsDataClient = new BetaAnalyticsDataClient();
    }

    if (analyticsDataClient) {
      console.log('Google Analytics Data API client initialized');
    }
    
    return analyticsDataClient;
  } catch (error) {
    console.error('Error initializing GA4 client:', error.message);
    console.warn('Google Analytics API data will not be available. Activity-based analytics will still work.');
    return null;
  }
};

// Initialize on module load
if (!analyticsDataClient) {
  analyticsDataClient = initializeGA4();
}

// Get analytics data
const getAnalyticsData = async (startDate, endDate) => {
  if (!analyticsDataClient) {
    return null;
  }

  try {
    const propertyId = process.env.GA4_PROPERTY_ID;
    
    if (!propertyId) {
      return null;
    }

    // Format dates
    const startDateStr = startDate.toISOString().split('T')[0];
    const endDateStr = endDate.toISOString().split('T')[0];

    // Run report for overall metrics
    const [response] = await analyticsDataClient.runReport({
      property: `properties/${propertyId}`,
      dateRanges: [
        {
          startDate: startDateStr,
          endDate: endDateStr,
        },
      ],
      dimensions: [
        {
          name: 'date',
        },
      ],
      metrics: [
        {
          name: 'activeUsers',
        },
        {
          name: 'screenPageViews',
        },
        {
          name: 'sessions',
        },
        {
          name: 'newUsers',
        },
        {
          name: 'eventCount',
        },
      ],
    });

    // Run report for top pages
    const [pagesResponse] = await analyticsDataClient.runReport({
      property: `properties/${propertyId}`,
      dateRanges: [
        {
          startDate: startDateStr,
          endDate: endDateStr,
        },
      ],
      dimensions: [
        {
          name: 'pagePath',
        },
      ],
      metrics: [
        {
          name: 'screenPageViews',
        },
        {
          name: 'activeUsers',
        },
      ],
      orderBys: [
        {
          metric: {
            metricName: 'screenPageViews',
          },
          desc: true,
        },
      ],
      limit: 10,
    });

    // Run report for top events
    const [eventsResponse] = await analyticsDataClient.runReport({
      property: `properties/${propertyId}`,
      dateRanges: [
        {
          startDate: startDateStr,
          endDate: endDateStr,
        },
      ],
      dimensions: [
        {
          name: 'eventName',
        },
      ],
      metrics: [
        {
          name: 'eventCount',
        },
      ],
      orderBys: [
        {
          metric: {
            metricName: 'eventCount',
          },
          desc: true,
        },
      ],
      limit: 10,
    });

    // Process overall metrics
    let totalActiveUsers = 0;
    let totalPageViews = 0;
    let totalSessions = 0;
    let totalNewUsers = 0;
    let totalEvents = 0;
    const dailyData = [];

    if (response.rows && response.rows.length > 0) {
      response.rows.forEach((row) => {
        const date = row.dimensionValues[0].value;
        const activeUsers = parseInt(row.metricValues[0].value || '0');
        const pageViews = parseInt(row.metricValues[1].value || '0');
        const sessions = parseInt(row.metricValues[2].value || '0');
        const newUsers = parseInt(row.metricValues[3].value || '0');
        const events = parseInt(row.metricValues[4].value || '0');

        totalActiveUsers += activeUsers;
        totalPageViews += pageViews;
        totalSessions += sessions;
        totalNewUsers += newUsers;
        totalEvents += events;

        dailyData.push({
          date,
          activeUsers,
          pageViews,
          sessions,
          newUsers,
          events,
        });
      });
    }

    // Process top pages
    const topPages = pagesResponse.rows && pagesResponse.rows.length > 0
      ? pagesResponse.rows.map((row) => ({
          pagePath: row.dimensionValues[0].value,
          pageViews: parseInt(row.metricValues[0].value || '0'),
          activeUsers: parseInt(row.metricValues[1].value || '0'),
        }))
      : [];

    // Process top events
    const topEvents = eventsResponse.rows && eventsResponse.rows.length > 0
      ? eventsResponse.rows.map((row) => ({
          eventName: row.dimensionValues[0].value,
          eventCount: parseInt(row.metricValues[0].value || '0'),
        }))
      : [];

    // Get realtime data (last 30 minutes)
    let realtimeData = null;
    try {
      const [realtimeResponse] = await analyticsDataClient.runRealtimeReport({
        property: `properties/${propertyId}`,
        dimensions: [
          {
            name: 'country',
          },
        ],
        metrics: [
          {
            name: 'activeUsers',
          },
        ],
      });

      let realtimeActiveUsers = 0;
      if (realtimeResponse.rows && realtimeResponse.rows.length > 0) {
        realtimeResponse.rows.forEach((row) => {
          realtimeActiveUsers += parseInt(row.metricValues[0].value || '0');
        });
      }

      realtimeData = {
        activeUsers: realtimeActiveUsers,
      };
    } catch (error) {
      console.warn('Could not fetch realtime data:', error.message);
    }

    return {
      summary: {
        totalActiveUsers,
        totalPageViews,
        totalSessions,
        totalNewUsers,
        totalEvents,
      },
      dailyData,
      topPages,
      topEvents,
      realtime: realtimeData,
    };
  } catch (error) {
    // Handle authentication/authorization errors gracefully
    if (error.code === 7 || error.message?.includes('PERMISSION_DENIED') || error.message?.includes('403')) {
      console.warn('GA4 API: Permission denied. Check service account has Viewer access to GA4 property.');
    } else if (error.code === 16 || error.message?.includes('UNAUTHENTICATED')) {
      console.warn('GA4 API: Authentication failed. Check service account credentials.');
    } else {
      console.warn('GA4 API: Error fetching data:', error.message || error.code);
    }
    throw error;
  }
};

// Get user engagement metrics
const getUserEngagementMetrics = async (startDate, endDate) => {
  if (!analyticsDataClient) {
    return null;
  }

  try {
    const propertyId = process.env.GA4_PROPERTY_ID;
    
    if (!propertyId) {
      return null;
    }

    const startDateStr = startDate.toISOString().split('T')[0];
    const endDateStr = endDate.toISOString().split('T')[0];

    const [response] = await analyticsDataClient.runReport({
      property: `properties/${propertyId}`,
      dateRanges: [
        {
          startDate: startDateStr,
          endDate: endDateStr,
        },
      ],
      metrics: [
        {
          name: 'averageSessionDuration',
        },
        {
          name: 'bounceRate',
        },
        {
          name: 'engagementRate',
        },
        {
          name: 'screenPageViewsPerSession',
        },
      ],
    });

    if (response.rows && response.rows.length > 0) {
      const row = response.rows[0];
      return {
        averageSessionDuration: parseFloat(row.metricValues[0].value || '0'),
        bounceRate: parseFloat(row.metricValues[1].value || '0'),
        engagementRate: parseFloat(row.metricValues[2].value || '0'),
        pagesPerSession: parseFloat(row.metricValues[3].value || '0'),
      };
    }

    return null;
  } catch (error) {
    // Handle errors gracefully - engagement metrics are optional
    if (error.code === 7 || error.message?.includes('PERMISSION_DENIED')) {
      console.warn('GA4 API: Permission denied for engagement metrics.');
    } else if (error.code === 16 || error.message?.includes('UNAUTHENTICATED')) {
      console.warn('GA4 API: Authentication failed for engagement metrics.');
    }
    // Don't log other errors as they're already handled in getAnalyticsData
    return null;
  }
};

module.exports = {
  getAnalyticsData,
  getUserEngagementMetrics,
  initializeGA4,
};

