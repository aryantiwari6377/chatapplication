# Hit /health 10 times through Nginx. You should see both api-1 and api-2.
$counts = @{}
1..10 | ForEach-Object {
  $body = Invoke-RestMethod -Uri "http://localhost:5000/health"
  $name = $body.instance
  if (-not $counts.ContainsKey($name)) { $counts[$name] = 0 }
  $counts[$name]++
  Write-Host ("{0}: instance={1} pid={2} port={3}" -f $_, $body.instance, $body.pid, $body.port)
}

Write-Host ""
Write-Host "Distribution:"
$counts.GetEnumerator() | ForEach-Object { Write-Host ("  {0} = {1}" -f $_.Key, $_.Value) }

if ($counts.Count -lt 2) {
  Write-Host "Only one instance answered. Nginx is not balancing, or only one API is running."
  exit 1
}

Write-Host "Load balancer is sending traffic to more than one backend."
