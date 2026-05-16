const fs = require('fs');
const path = require('path');

const token = 'sbp_e262cd1b865d2cf83a6c02129076057a48b0c154';
const projectRef = 'djpihxmlawigeyqrojgq';
const sqlPath = path.join(__dirname, 'migrations', '20260318100000_follow_ups_table.sql');
const sql = fs.readFileSync(sqlPath, 'utf8');

async function applySql() {
  console.log(`Applying SQL to project ${projectRef}...`);
  try {
    const response = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/database/query`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ query: sql })
    });

    const result = await response.json();
    console.log(JSON.stringify(result, null, 2));
    
    if (response.ok) {
       console.log("SQL applied successfully!");
    } else {
       console.error("Failed to apply SQL.");
       process.exit(1);
    }
  } catch (error) {
    console.error("Error applying SQL:", error);
    process.exit(1);
  }
}

applySql();
