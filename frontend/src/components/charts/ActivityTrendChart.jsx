import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const ActivityTrendChart = ({ data, period }) => {
  // Transform dailyActivity data to chart format
  const chartData = data?.map(item => {
    // Handle date format - item._id is a string like "2025-11-08"
    let dateStr = item._id;
    if (dateStr && !isNaN(Date.parse(dateStr))) {
      const date = new Date(dateStr + 'T00:00:00'); // Add time to avoid timezone issues
      dateStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }
    return {
      date: dateStr || item._id,
      activities: item.count || 0
    };
  }) || [];

  return (
    <div className="chart-container">
      <h3>Daily Activity Trend ({period} days)</h3>
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={chartData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis 
            dataKey="date" 
            angle={-45} 
            textAnchor="end" 
            height={80}
            interval="preserveStartEnd"
          />
          <YAxis />
          <Tooltip 
            contentStyle={{ backgroundColor: '#fff', border: '1px solid #ccc', borderRadius: '4px' }}
          />
          <Legend />
          <Line 
            type="monotone" 
            dataKey="activities" 
            stroke="#8884d8" 
            strokeWidth={2}
            name="Activities"
            dot={{ r: 4 }}
            activeDot={{ r: 6 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

export default ActivityTrendChart;

