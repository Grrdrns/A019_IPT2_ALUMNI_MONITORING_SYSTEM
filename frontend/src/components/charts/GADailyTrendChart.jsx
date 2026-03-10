import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const GADailyTrendChart = ({ data, period }) => {
  // Transform GA4 dailyData to chart format
  const chartData = data?.map(item => {
    // Handle date format - item.date is a string like "20251108" or "2025-11-08"
    let dateStr = item.date;
    if (dateStr) {
      // If date is in YYYYMMDD format, convert it
      if (dateStr.length === 8 && /^\d+$/.test(dateStr)) {
        dateStr = `${dateStr.substring(0, 4)}-${dateStr.substring(4, 6)}-${dateStr.substring(6, 8)}`;
      }
      if (!isNaN(Date.parse(dateStr))) {
        const date = new Date(dateStr + 'T00:00:00');
        dateStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      }
    }
    return {
      date: dateStr || item.date,
      pageViews: item.pageViews || 0,
      sessions: item.sessions || 0,
      activeUsers: item.activeUsers || 0,
      newUsers: item.newUsers || 0
    };
  }) || [];

  return (
    <div className="chart-container">
      <h3>Daily Trends ({period} days)</h3>
      <ResponsiveContainer width="100%" height={350}>
        <LineChart data={chartData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis 
            dataKey="date" 
            angle={-45} 
            textAnchor="end" 
            height={80}
            interval="preserveStartEnd"
          />
          <YAxis yAxisId="left" />
          <YAxis yAxisId="right" orientation="right" />
          <Tooltip 
            contentStyle={{ backgroundColor: '#fff', border: '1px solid #ccc', borderRadius: '4px' }}
          />
          <Legend />
          <Line 
            yAxisId="left"
            type="monotone" 
            dataKey="sessions" 
            stroke="#82ca9d" 
            strokeWidth={2}
            name="Sessions"
            dot={{ r: 3 }}
          />
          <Line 
            yAxisId="right"
            type="monotone" 
            dataKey="activeUsers" 
            stroke="#ffc658" 
            strokeWidth={2}
            name="Active Users"
            dot={{ r: 3 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

export default GADailyTrendChart;

