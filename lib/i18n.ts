const bn: Record<string, string> = {
  'Sign in': 'সাইন ইন', 'Sign out': 'সাইন আউট', 'Email': 'ইমেইল', 'Password': 'পাসওয়ার্ড', 'Wrong email or password.': 'ইমেইল বা পাসওয়ার্ড ভুল।',
  'Super Admin': 'সুপার অ্যাডমিন', 'Pending Renewal Requests': 'অপেক্ষমাণ নবায়ন অনুরোধ', 'Restaurants': 'রেস্টুরেন্ট', 'Plans': 'প্ল্যান', 'Plan': 'প্ল্যান',
  'Approve': 'অনুমোদন', 'Reject': 'বাতিল', 'Suspend': 'স্থগিত', 'Activate': 'চালু করুন', 'Create restaurant': 'রেস্টুরেন্ট তৈরি করুন', 'Name': 'নাম',
  'Link name (a-z, 0-9, -)': 'লিংক নাম (a-z, 0-9, -)', 'Owner email': 'মালিকের ইমেইল', 'Expires': 'মেয়াদ শেষ', 'Not activated': 'চালু হয়নি', 'Payment': 'পেমেন্ট',
  'Reviews': 'রিভিউ', 'Publish': 'প্রকাশ', 'Hide': 'লুকান', 'Report': 'রিপোর্ট', 'Reported': 'রিপোর্ট করা', 'Audit log': 'অডিট লগ', 'Save': 'সংরক্ষণ', 'Add': 'যোগ করুন', 'Delete': 'মুছুন',
  'Your restaurants': 'আপনার রেস্টুরেন্ট', 'Manage': 'পরিচালনা', 'Kitchen': 'রান্নাঘর', 'Menu': 'মেনু', 'Category': 'ক্যাটাগরি', 'Categories': 'ক্যাটাগরি',
  'Dish name': 'খাবারের নাম', 'Dish name (Bangla)': 'খাবারের নাম (বাংলা)', 'Description': 'বিবরণ', 'Description (Bangla)': 'বিবরণ (বাংলা)',
  'Price (৳)': 'দাম (৳)', 'Quantity (empty = unlimited)': 'পরিমাণ (খালি = সীমাহীন)', 'Available': 'পাওয়া যাচ্ছে', 'Photo (JPG, PNG, WebP, max 2 MB)': 'ছবি (JPG, PNG, WebP, সর্বোচ্চ ২ MB)',
  'Logo': 'লোগো', 'Cover image': 'কভার ছবি', 'Upload': 'আপলোড', 'Tables and QR codes': 'টেবিল ও QR কোড', 'Table': 'টেবিল', 'Table name': 'টেবিলের নাম',
  'Subscription': 'সাবস্ক্রিপশন', 'Renew': 'নবায়ন', 'Send the money first, then submit these details.': 'আগে টাকা পাঠান, তারপর তথ্য জমা দিন।',
  'Your mobile number': 'আপনার মোবাইল নম্বর', 'Transaction ID': 'ট্রানজ্যাকশন আইডি', 'Waiting for verification.': 'যাচাইয়ের অপেক্ষায়।',
  'Kitchen staff email': 'রান্নাঘরের কর্মীর ইমেইল', 'Add to cart': 'কার্টে যোগ করুন', 'Your cart': 'আপনার কার্ট', 'Place order': 'অর্ডার করুন', 'Total': 'মোট',
  'This menu is not available.': 'এই মেনু পাওয়া যাচ্ছে না।', 'preparing': 'প্রস্তুত হচ্ছে', 'ready': 'তৈরি', 'completed': 'সম্পন্ন', 'cancelled': 'বাতিল',
  'Ready': 'তৈরি', 'Completed': 'সম্পন্ন', 'Cancel': 'বাতিল করুন', 'No open orders.': 'কোনো অর্ডার নেই।', 'Your order': 'আপনার অর্ডার',
  'Rating (1-5)': 'রেটিং (১-৫)', 'Comment': 'মন্তব্য', 'Send review': 'রিভিউ পাঠান', 'Thank you for your review.': 'রিভিউয়ের জন্য ধন্যবাদ।', 'Order sent. Status:': 'অর্ডার পাঠানো হয়েছে। অবস্থা:',
};
export type Lang = 'en' | 'bn';
export const tr = (lang: Lang) => (s: string) => (lang === 'bn' ? bn[s] ?? s : s);
export const pick = (lang: Lang, row: any, key: string) => (lang === 'bn' && row[`${key}_bn`]) || row[`${key}_en`];
