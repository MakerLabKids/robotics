# Prints 'sha256-<base64>' of the first <style> element's exact text in the page on stdin
# (what a browser checks against the Content-Security-Policy). Used by survey-e2e.sh.
import sys, re, hashlib, base64
m = re.search(r'<style>(.*?)</style>', sys.stdin.read(), re.S)
print("'sha256-" + base64.b64encode(hashlib.sha256(m.group(1).encode()).digest()).decode() + "'" if m else 'none')
