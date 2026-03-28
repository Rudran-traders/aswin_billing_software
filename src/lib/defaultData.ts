import { supabase } from './supabase';

export async function ensureDefaultProducts(userId: string) {
	try {
		// Check if user already has products.
		// RLS ensures they can only see their own products, but we explicitly filter as well for clarity.
		const { data: existingProducts, error: fetchError } = await supabase
			.from('products')
			.select('id')
			.eq('user_id', userId)
			.limit(1);

		if (fetchError) throw fetchError;

		// If products exist, the user already went through initialization
		if (existingProducts && existingProducts.length > 0) {
			return;
		}

		// Insert default products matching specific HSN codes and GST rates
		const defaultProducts = [
			{
				user_id: userId,
				name: 'Cement',
				hsn_code: '25232930',
				gst_rate: 18.0,
				unit: 'Bags',
				current_stock: 0
			},
			{
				user_id: userId,
				name: 'Steel',
				hsn_code: '72142090',
				gst_rate: 18.0,
				unit: 'Tonnes',
				current_stock: 0
			},
			{
				user_id: userId,
				name: 'AAC Joint',
				hsn_code: '38160000',
				gst_rate: 18.0,
				unit: 'Bags',
				current_stock: 0
			},
			{
				user_id: userId,
				name: 'AAC Block',
				hsn_code: '68159910',
				gst_rate: 12.0,
				unit: 'Nos',
				current_stock: 0
			}
		];

		const { error: insertError } = await supabase
			.from('products')
			.insert(defaultProducts);

		if (insertError) {
			console.error('Error inserting default products:', insertError);
		}
	} catch (error) {
		console.error('Error in ensureDefaultProducts:', error);
	}
}
