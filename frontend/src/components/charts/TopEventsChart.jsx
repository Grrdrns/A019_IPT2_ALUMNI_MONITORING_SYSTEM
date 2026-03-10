import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const TopEventsChart = ({ data }) => {
  // Transform topEvents data to chart format
  const chartData = data?.slice(0, 10).map(item => ({
    event: item.eventName || 'Unknown',
    count: item.eventCount || 0
  })) || [];

  return (
    <div className="chart-container">
      <h3>Top Events</h3>
      <ResponsiveContainer width="100%" height={350}>
        <BarChart data={chartData} margin={{ top: 5, right: 30, left: 20, bottom: 80 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis 
            dataKey="event" 
            angle={-45} 
            textAnchor="end" 
            height={100}
            interval={0}
            tick={{ fontSize: 12 }}
          />
          <YAxis />
          <Tooltip 
            contentStyle={{ backgroundColor: '#fff', border: '1px solid #ccc', borderRadius: '4px' }}
          />
          <Legend />
          <Bar dataKey="count" fill="#ff7300" name="Event Count" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export default TopEventsChart;

