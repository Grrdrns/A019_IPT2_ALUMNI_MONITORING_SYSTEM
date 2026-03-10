import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const ActivityBreakdownChart = ({ data }) => {
  // Transform activityStats data to chart format
  const chartData = data?.map(item => ({
    action: item._id?.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()) || 'Unknown',
    count: item.count || 0
  })) || [];

  // Sort by count descending
  chartData.sort((a, b) => b.count - a.count);

  return (
    <div className="chart-container">
      <h3>Activity Breakdown</h3>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={chartData} margin={{ top: 5, right: 30, left: 20, bottom: 80 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis 
            dataKey="action" 
            angle={-45} 
            textAnchor="end" 
            height={100}
            interval={0}
          />
          <YAxis />
          <Tooltip 
            contentStyle={{ backgroundColor: '#fff', border: '1px solid #ccc', borderRadius: '4px' }}
          />
          <Legend />
          <Bar dataKey="count" fill="#8884d8" name="Count" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export default ActivityBreakdownChart;

