import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const TopActiveUsersChart = ({ data }) => {
  // Transform topActiveUsers data to chart format
  const chartData = data?.map(item => ({
    name: item.name?.trim() || 'Unknown User',
    activities: item.activityCount || 0
  })) || [];

  return (
    <div className="chart-container">
      <h3>Top Active Users</h3>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart 
          data={chartData} 
          layout="vertical"
          margin={{ top: 5, right: 30, left: 100, bottom: 5 }}
        >
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis type="number" />
          <YAxis 
            dataKey="name" 
            type="category" 
            width={90}
            tick={{ fontSize: 12 }}
          />
          <Tooltip 
            contentStyle={{ backgroundColor: '#fff', border: '1px solid #ccc', borderRadius: '4px' }}
          />
          <Legend />
          <Bar dataKey="activities" fill="#8884d8" name="Activity Count" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export default TopActiveUsersChart;

