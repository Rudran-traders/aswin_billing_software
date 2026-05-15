import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { ensureDefaultProducts } from '@/lib/defaultData';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

export default function Login() {
	const [isSignUp, setIsSignUp] = useState(false);
	const [email, setEmail] = useState('');
	const [password, setPassword] = useState('');
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [success, setSuccess] = useState<string | null>(null);
	const navigate = useNavigate();

	const handleAuth = async (e: React.FormEvent) => {
		e.preventDefault();
		setLoading(true);
		setError(null);
		setSuccess(null);

		const { data, error } = await supabase.auth.signInWithPassword({
			email,
			password,
		});

		if (error) {
			setError(error.message);
		} else if (data.session?.user) {
			await ensureDefaultProducts(data.session.user.id);
			navigate('/');
		}
		
		setLoading(false);
	};

	return (
		<div className="min-h-screen flex items-center justify-center bg-background p-4">
			<Card className="w-full max-w-md">
				<form onSubmit={handleAuth}>
					<CardHeader className="space-y-1">
						<CardTitle className="text-2xl font-bold">
							Sign in
						</CardTitle>
						<CardDescription>
							Enter your email and password to access ASWIN ASSOCIATES
						</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4">
						{error && (
							<div className="bg-destructive/15 text-destructive text-sm p-3 rounded-md">
								{error}
							</div>
						)}
						{success && (
							<div className="bg-green-100 text-green-800 text-sm p-3 rounded-md">
								{success}
							</div>
						)}
						<div className="space-y-2">
							<Label htmlFor="email">Email</Label>
							<Input
								id="email"
								type="email"
								placeholder="m@example.com"
								value={email}
								onChange={(e) => setEmail(e.target.value)}
								required
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="password">Password</Label>
							<Input
								id="password"
								type="password"
								value={password}
								onChange={(e) => setPassword(e.target.value)}
								required
							/>
						</div>
					</CardContent>
					<CardFooter className="flex flex-col space-y-4">
						<Button className="w-full" type="submit" disabled={loading}>
							{loading ? "Signing in..." : "Sign in"}
						</Button>
					</CardFooter>
				</form>
			</Card>
		</div>
	);
}
