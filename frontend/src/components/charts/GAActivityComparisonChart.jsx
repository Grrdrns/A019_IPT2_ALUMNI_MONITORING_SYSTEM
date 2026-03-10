import { ComposedChart, Line, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const GAActivityComparisonChart = ({ ga4Data, internalData, period }) => {
  // Combine GA4 daily data with internal daily activity
  const chartData = [];
  
  // Create a map of dates for internal data
  const internalMap = new Map();
  internalData?.forEach(item => {
    const date = item._id;
    internalMap.set(date, item.count || 0);
  });

  // Combine with GA4 data
  ga4Data?.forEach(item => {
    let date = item.date;
    // If date is in YYYYMMDD format, convert it to YYYY-MM-DD for matching
    let dateKey = date;
    if (date && date.length === 8 && /^\d+$/.test(date)) {
      dateKey = `${date.substring(0, 4)}-${date.substring(4, 6)}-${date.substring(6, 8)}`;
    }
    const internalCount = internalMap.get(dateKey) || internalMap.get(date) || 0;
    
    // Format date for display
    let dateStr = dateKey || date;
    if (dateStr && !isNaN(Date.parse(dateStr))) {
      const dateObj = new Date(dateStr + 'T00:00:00');
      dateStr = dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }
    
    chartData.push({
      date: dateStr,
      ga4Events: item.events || 0,
      internalActivities: internalCount,
      pageViews: item.pageViews || 0
    });
  });

  // If no GA4 data, use internal data only
  if (chartData.length === 0 && internalData) {
    internalData.forEach(item => {
      let dateStr = item._id;
      if (dateStr && !isNaN(Date.parse(dateStr))) {
        const date = new Date(dateStr + 'T00:00:00');
        dateStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      }
      chartData.push({
        date: dateStr || item._id,
        ga4Events: 0,
        internalActivities: item.count || 0,
        pageViews: 0
      });
    });
  }

  return (
    <div className="chart-container">
      <h3>GA4 Events vs Internal Activities Comparison ({period} days)</h3>
      <ResponsiveContainer width="100%" height={350}>
        <ComposedChart data={chartData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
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
          <Bar 
            yAxisId="left"
            dataKey="internalActivities" 
            fill="#8884d8" 
            name="Internal Activities"
          />
          <Bar 
            yAxisId="left"
            dataKey="ga4Events" 
            fill="#82ca9d" 
            name="GA4 Events"
          />
          <Line 
            yAxisId="right"
            type="monotone" 
            dataKey="pageViews" 
            stroke="#ff7300" 
            strokeWidth={2}
            name="Page Views"
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
};

export default GAActivityComparisonChart;

