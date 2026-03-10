import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const TopPagesChart = ({ data }) => {
  // Transform topPages data to chart format
  const chartData = data?.slice(0, 10).map(item => ({
    page: item.pagePath?.length > 30 ? item.pagePath.substring(0, 30) + '...' : item.pagePath,
    pageViews: item.pageViews || 0,
    activeUsers: item.activeUsers || 0
  })) || [];

  return (
    <div className="chart-container">
      <h3>Top Pages by Page Views</h3>
      <ResponsiveContainer width="100%" height={350}>
        <BarChart 
          data={chartData} 
          layout="vertical"
          margin={{ top: 5, right: 30, left: 150, bottom: 5 }}
        >
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis type="number" />
          <YAxis 
            dataKey="page" 
            type="category" 
            width={140}
            tick={{ fontSize: 12 }}
          />
          <Tooltip 
            contentStyle={{ backgroundColor: '#fff', border: '1px solid #ccc', borderRadius: '4px' }}
          />
          <Legend />
          <Bar dataKey="pageViews" fill="#8884d8" name="Page Views" />
          <Bar dataKey="activeUsers" fill="#82ca9d" name="Active Users" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export default TopPagesChart;

