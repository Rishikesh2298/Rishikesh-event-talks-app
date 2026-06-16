import os
import re
import json
import datetime
import requests
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

CACHE_FILE = os.path.join(os.path.dirname(__file__), 'feed_cache.json')
FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def clean_html_to_text(html_content):
    if not html_content:
        return ""
    # Format links: <a href="url">text</a> -> text (url)
    text = re.sub(r'<a\s+[^>]*href="([^"]+)"[^>]*>(.*?)</a>', r'\2 (\1)', html_content)
    # Strip HTML tags
    text = re.sub(r'<[^>]+>', '', text)
    # Clean up HTML entities
    entities = {
        '&nbsp;': ' ',
        '&amp;': '&',
        '&lt;': '<',
        '&gt;': '>',
        '&quot;': '"',
        '&#39;': "'",
        '&rsquo;': "'",
        '&lsquo;': "'",
        '&ldquo;': '"',
        '&rdquo;': '"',
        '&hellip;': '...'
    }
    for entity, replacement in entities.items():
        text = text.replace(entity, replacement)
    # Replace multiple whitespaces/newlines with a single space
    text = re.sub(r'\s+', ' ', text)
    return text.strip()

def parse_feed_content(content_html):
    if not content_html:
        return []
    
    content_html = content_html.strip()
    
    # Match <h3>(.*?)</h3> followed by the content up to the next <h3> or end of string
    pattern = r'<h3>(.*?)</h3>\s*(.*?)(?=\s*<h3>|$)'
    matches = re.findall(pattern, content_html, re.DOTALL)
    
    if not matches:
        return [{
            "id": "gen-0",
            "type": "General",
            "html": content_html,
            "text": clean_html_to_text(content_html)
        }]
    
    updates = []
    for idx, (match_type, match_html) in enumerate(matches):
        updates.append({
            "id": f"update-{idx}",
            "type": match_type.strip(),
            "html": match_html.strip(),
            "text": clean_html_to_text(match_html)
        })
    return updates

def fetch_and_parse_feed():
    try:
        response = requests.get(FEED_URL, timeout=15)
        response.raise_for_status()
        
        # Parse XML
        root = ET.fromstring(response.content)
        # Atom Namespace
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        
        feed_title = root.find('atom:title', ns).text if root.find('atom:title', ns) is not None else "BigQuery Release Notes"
        
        entries = []
        for entry_idx, entry in enumerate(root.findall('atom:entry', ns)):
            title = entry.find('atom:title', ns).text
            updated = entry.find('atom:updated', ns).text
            
            link_elem = entry.find("atom:link[@rel='alternate']", ns)
            if link_elem is None:
                link_elem = entry.find("atom:link", ns)
            link = link_elem.attrib.get('href') if link_elem is not None else ""
            
            content_elem = entry.find('atom:content', ns)
            content_html = content_elem.text if content_elem is not None else ""
            
            updates = parse_feed_content(content_html)
            
            # Unique anchor for URL reference
            anchor = link.split('#')[-1] if '#' in link else title.replace(' ', '_')
            
            # Format date for cleaner display
            date_str = title
            try:
                # Expecting format "June 15, 2026"
                parsed_date = datetime.datetime.strptime(title, "%B %d, %Y")
                date_str = parsed_date.strftime("%b %d, %Y")
            except Exception:
                pass
                
            entries.append({
                "id": f"entry-{entry_idx}",
                "date": title,
                "display_date": date_str,
                "updated": updated,
                "link": link,
                "anchor": anchor,
                "updates": updates
            })
            
        data = {
            "title": feed_title,
            "last_fetched": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "entries": entries
        }
        
        # Save to Cache file
        with open(CACHE_FILE, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
            
        return data, None
    except Exception as e:
        return None, str(e)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    
    if not force_refresh and os.path.exists(CACHE_FILE):
        try:
            with open(CACHE_FILE, 'r', encoding='utf-8') as f:
                data = json.load(f)
            return jsonify({"status": "success", "source": "cache", "data": data})
        except Exception:
            pass
            
    data, error = fetch_and_parse_feed()
    if error:
        if os.path.exists(CACHE_FILE):
            try:
                with open(CACHE_FILE, 'r', encoding='utf-8') as f:
                    data = json.load(f)
                return jsonify({
                    "status": "warning", 
                    "message": f"Failed to refresh feed: {error}. Loaded cached version.", 
                    "source": "cache", 
                    "data": data
                })
            except Exception:
                pass
        return jsonify({"status": "error", "message": error}), 500
        
    return jsonify({"status": "success", "source": "network", "data": data})

if __name__ == '__main__':
    app.run(debug=True, port=5000)
